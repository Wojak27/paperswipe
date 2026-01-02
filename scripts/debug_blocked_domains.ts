import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
    console.error('Missing Supabase credentials. Run with: node --env-file=.env.local scripts/debug_blocked_domains.ts'); // Updated instruction
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function checkBlockedDomains() {
    console.log('Fetching blocked domains...');
    const { data, error } = await supabase
        .from('blocked_pdf_domains')
        .select('*');

    if (error) {
        console.error('Error fetching blocked domains:', error);
        return;
    }

    if (data.length === 0) {
        console.log('No domains are currently blocked.');
    } else {
        console.log(`Found ${data.length} blocked domains:`);
        console.table(data);
    }
}

checkBlockedDomains();
