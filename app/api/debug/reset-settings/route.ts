import { NextResponse } from 'next/server';

/**
 * Debug endpoint to return JavaScript that clears localStorage and resets settings
 * Open this URL in your browser to run the reset script
 */
export async function GET() {
  const html = `
<!DOCTYPE html>
<html>
<head>
  <title>Reset Deck Settings</title>
  <style>
    body {
      font-family: system-ui, -apple-system, sans-serif;
      max-width: 600px;
      margin: 100px auto;
      padding: 20px;
      background: #f9fafb;
    }
    .card {
      background: white;
      padding: 30px;
      border-radius: 12px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.1);
    }
    button {
      background: #3b82f6;
      color: white;
      border: none;
      padding: 12px 24px;
      border-radius: 8px;
      font-size: 16px;
      cursor: pointer;
      margin-top: 20px;
    }
    button:hover {
      background: #2563eb;
    }
    .success {
      color: #059669;
      margin-top: 20px;
      font-weight: 500;
    }
    .info {
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      padding: 12px;
      border-radius: 8px;
      margin-top: 20px;
      font-size: 14px;
    }
    code {
      background: #f1f5f9;
      padding: 2px 6px;
      border-radius: 4px;
      font-size: 13px;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>Reset Deck Settings</h1>
    <p>This will reset your deck settings to default categories with papers available in the database.</p>

    <div class="info">
      <strong>Current Issue:</strong> Your settings are set to <code>cs.AR</code> which has no papers.<br>
      <strong>Fix:</strong> Reset to <code>cs.AI</code> and <code>cs.LG</code> which have 13 and 18 papers respectively.
    </div>

    <button onclick="resetSettings()">Reset to cs.AI & cs.LG</button>

    <div id="result"></div>
  </div>

  <script>
    function resetSettings() {
      // Clear old settings
      localStorage.removeItem('deckSettings');

      // Set new default settings
      const defaultSettings = {
        sortBy: 'newest',
        categories: ['cs.AI', 'cs.LG']
      };

      localStorage.setItem('deckSettings', JSON.stringify(defaultSettings));

      // Show success message
      document.getElementById('result').innerHTML =
        '<div class="success">✓ Settings reset successfully!<br><br>Please refresh the /console/deck page to see papers.</div>';

      // Auto-redirect after 2 seconds
      setTimeout(() => {
        window.location.href = '/console/deck';
      }, 2000);
    }
  </script>
</body>
</html>
  `;

  return new Response(html, {
    headers: {
      'Content-Type': 'text/html',
    },
  });
}
