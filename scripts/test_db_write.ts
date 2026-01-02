
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
    console.error('Missing Supabase credentials. Run with --env-file=.env.local');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function testWrite() {
    const testDomain = 'test-blocked-domain.com';
    console.log(`Attempting to write test domain: ${testDomain}`);

    const { error: writeError } = await supabase
        .from('blocked_pdf_domains')
        .upsert({
            domain: testDomain,
            last_error_code: 999,
            updated_at: new Date().toISOString()
        }, { onConflict: 'domain' });

    if (writeError) {
        console.error('❌ Write failed:', writeError);
        return;
    }
    console.log('✅ Write successful (or at least no error returned).');

    console.log('Attempting to read back...');
    const { data, error: readError } = await supabase
        .from('blocked_pdf_domains')
        .select('*')
        .eq('domain', testDomain);

    if (readError) {
        console.error('❌ Read failed:', readError);
    } else {
        console.log('Read result:', data);
        if (data && data.length > 0) {
            console.log('✅ Verified: Row exists in database.');

            // Clean up
            console.log('Cleaning up...');
            await supabase.from('blocked_pdf_domains').delete().eq('domain', testDomain);
        } else {
            console.error('❌ Verified: Row does NOT exist despite successful write log.');
        }
    }
}

testWrite();
