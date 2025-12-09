
import { createClient } from "@supabase/supabase-js";

// Load env vars from .env.local manually if running via ts-node
import * as dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const CRON_SECRET = process.env.CRON_SECRET!;
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

async function testPdfDownload() {
    if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
        console.error("Missing Supabase credentials in .env.local");
        process.exit(1);
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

    console.log("1. Finding a paper without PDF path...");
    const { data: papers } = await supabase
        .from("papers")
        .select("id, pdf_url")
        .filter("pdf_url", "not.is", null) // Ensure it has a URL
        .is("pdf_path", null)
        .limit(1);

    if (!papers || papers.length === 0) {
        console.log("No eligible papers found. Please ingest some papers first.");
        return;
    }

    const paper = papers[0];
    console.log(`Found paper: ${paper.id} (${paper.pdf_url})`);

    console.log("2. Triggering download job...");

    const response = await fetch(`${APP_URL}/api/jobs/download-pdfs`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${CRON_SECRET}`,
        },
        body: JSON.stringify({ paperIds: [paper.id] }),
    });

    if (!response.ok) {
        console.error(`Job failed with status ${response.status}`);
        const text = await response.text();
        console.error(text);
        return;
    }

    const result = await response.json();
    console.log("Job result:", result);

    if (result.downloaded > 0) {
        console.log("3. Verifying database update...");
        const { data: updated } = await supabase
            .from("papers")
            .select("pdf_path")
            .eq("id", paper.id)
            .single();

        if (updated?.pdf_path) {
            console.log(`Success! PDF path set to: ${updated.pdf_path}`);
        } else {
            console.error("Failed: PDF path is still null");
        }
    } else {
        console.log("Job did not download the PDF (maybe failed internally).");
    }
}

testPdfDownload();
