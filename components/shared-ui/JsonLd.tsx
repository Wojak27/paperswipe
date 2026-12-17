export function BreadcrumbJsonLd() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      {
        "@type": "ListItem",
        "position": 1,
        "name": "Home",
        "item": "https://paperswipe.co"
      },
      {
        "@type": "ListItem",
        "position": 2,
        "name": "Discover Papers",
        "item": "https://paperswipe.co/console/deck"
      },
      {
        "@type": "ListItem",
        "position": 3,
        "name": "Pricing",
        "item": "https://paperswipe.co/pricing"
      },
      {
        "@type": "ListItem",
        "position": 4,
        "name": "FAQ",
        "item": "https://paperswipe.co/faq"
      },
      {
        "@type": "ListItem",
        "position": 5,
        "name": "About",
        "item": "https://paperswipe.co/about"
      }
    ]
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
    />
  );
}

export function OrganizationJsonLd() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "name": "PaperSwipe",
    "url": "https://paperswipe.co",
    "logo": "https://paperswipe.co/icon-512.png",
    "sameAs": [
      "https://www.reddit.com/r/PaperSwipe/"
    ],
    "contactPoint": {
      "@type": "ContactPoint",
      "email": "support@paperswipe.co",
      "contactType": "customer support"
    }
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
    />
  );
}

export function WebApplicationJsonLd() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "name": "PaperSwipe",
    "url": "https://paperswipe.co",
    "description": "AI-powered research paper discovery app. Swipe through papers like social media, save what interests you, and get personalized recommendations.",
    "applicationCategory": "EducationalApplication",
    "operatingSystem": "Web",
    "offers": {
      "@type": "AggregateOffer",
      "lowPrice": "0",
      "highPrice": "59",
      "priceCurrency": "EUR",
      "offerCount": "3"
    },
    "featureList": [
      "AI-powered paper recommendations",
      "Swipe-based paper discovery",
      "Paper organization into collections",
      "PDF preview and reading",
      "Daily personalized feeds"
    ],
    "screenshot": "https://paperswipe.co/api/og/default"
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
    />
  );
}

export function FAQPageJsonLd() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      {
        "@type": "Question",
        "name": "What is PaperSwipe?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "PaperSwipe is an AI-powered research paper discovery app that helps researchers find relevant papers quickly. Swipe through papers like social media - right for interesting, left to skip."
        }
      },
      {
        "@type": "Question",
        "name": "Is PaperSwipe free to use?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes! PaperSwipe has a free forever tier with daily paper saves and access to New & Relevant discovery modes. You can upgrade to Beta Lifetime (€59 one-time) for unlimited saves, AI-powered recommendations, and advanced features."
        }
      },
      {
        "@type": "Question",
        "name": "How does the paper discovery work?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "PaperSwipe uses AI to learn from your swipes and preferences. The more you use it, the better it gets at recommending papers that match your research interests. You can also search for specific topics or authors."
        }
      },
      {
        "@type": "Question",
        "name": "What is Hot?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Hot is your collection of papers you swiped right on. Papers stay in Hot for 24 hours, giving you time to review them more carefully before deciding to save to a collection or let them expire."
        }
      },
      {
        "@type": "Question",
        "name": "Can I organize papers into collections?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes! You can create collections to organize papers by topic, research area, or any way you prefer. This helps you build a personal research library for deep-dive reading."
        }
      }
    ]
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
    />
  );
}
