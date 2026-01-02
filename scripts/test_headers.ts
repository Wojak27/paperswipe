
const NEJM_URL = 'https://www.nejm.org/doi/pdf/10.1056/NEJM200002033420503?articleTools=true';

// 1. Current Headers (Baseline)
const BASELINE_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'Accept-Encoding': 'gzip, deflate, br',
    'Referer': new URL(NEJM_URL).origin,
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'cross-site',
    'Sec-Fetch-User': '?1',
    'Upgrade-Insecure-Requests': '1',
    'Cache-Control': 'no-cache',
};

// 2. Minimal Headers (Usually blocked)
const MINIMAL_HEADERS = {
    'User-Agent': 'node-fetch',
};

// 3. ZenRows/Scraping Best Practices (More restrictive Accept, different UA)
const ZENROWS_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.5',
    'Accept-Encoding': 'gzip, deflate, br',
    'Connection': 'keep-alive',
    'Upgrade-Insecure-Requests': '1',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
    'Sec-Fetch-User': '?1',
    'Pragma': 'no-cache',
    'Cache-Control': 'no-cache',
};


// 4. Google Referer Strategy
const GOOGLE_REFERER_HEADERS = {
    ...ZENROWS_HEADERS,
    'Referer': 'https://www.google.com/',
    'Sec-Fetch-Site': 'cross-site',
};

// 5. Firefox Strategy
const FIREFOX_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:123.0) Gecko/20100101 Firefox/123.0',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.5',
    'Accept-Encoding': 'gzip, deflate, br',
    'Connection': 'keep-alive',
    'Upgrade-Insecure-Requests': '1',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
    'Sec-Fetch-User': '?1',
    'Te': 'trailers',
};


async function testHeaders(name: string, headers: any, url: string = NEJM_URL) {
    console.log(`\n--- Testing ${name} ---`);
    try {
        const response = await fetch(url, {
            headers: headers,
            redirect: 'follow'
        });

        console.log(`Status: ${response.status} ${response.statusText}`);
        const contentType = response.headers.get('content-type');
        console.log(`Content-Type: ${contentType}`);

        if (response.ok && contentType?.includes('pdf')) {
            console.log('✅ SUCCESS: PDF Fetched');
            return true;
        } else if (response.ok) {
            console.log('⚠️  WARNING: OK but not PDF (likely landing page or blocking page)');
            // console.log(await response.text().then(t => t.substring(0, 200)));
        } else {
            console.log('❌ FAIL: Request Failed');
        }
    } catch (e) {
        console.log(`❌ ERROR: ${e}`);
    }
    return false;
}

// 6. Clean URL Strategy (No params)
const NEJM_CLEAN_URL = 'https://www.nejm.org/doi/pdf/10.1056/NEJM200002033420503';

// 7. Simplified "Old School" Browser (No Sec-Fetch)
const OLD_SCHOOL_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.3 Safari/605.1.15',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'Connection': 'keep-alive',
    'Upgrade-Insecure-Requests': '1',
};

async function run() {
    console.log(`Testing URL: ${NEJM_URL}`);

    // Control: Arxiv (Should PASS)
    console.log('\n--- Control: arXiv.org (Expected PASS) ---');
    await testHeaders('Arxiv Control', BASELINE_HEADERS, 'https://arxiv.org/pdf/2312.12456.pdf');

    // Test Minimal/Baseline again just to see
    // await testHeaders('Baseline (Current)', BASELINE_HEADERS);

    // Test Clean URL
    console.log('\n--- Testing Clean URL ---');
    await testHeaders('Clean URL + Baseline', BASELINE_HEADERS, NEJM_CLEAN_URL);

    // Test Old School
    await testHeaders('Old School (No Sec-Fetch)', OLD_SCHOOL_HEADERS);

    // Test with Cookie (Empty for now, but placeholder if user provides)
    // await testHeaders('With Dummy Cookie', { ...BASELINE_HEADERS, Cookie: 'session=test' });

    // Check Homepage first to see if it's IP blocking
    console.log('\n--- Checking Homepage Access ---');
    await testHeaders('Homepage Check', ZENROWS_HEADERS, 'https://www.nejm.org');

    await testHeaders('Minimal (Control)', MINIMAL_HEADERS);
    await testHeaders('Baseline (Current)', BASELINE_HEADERS);
    await testHeaders('ZenRows Suggested', ZENROWS_HEADERS);
    await testHeaders('Google Referer', GOOGLE_REFERER_HEADERS);
    await testHeaders('Firefox UA', FIREFOX_HEADERS);
}

run();

