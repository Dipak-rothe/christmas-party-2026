/**
 * Christmas Party RSVP Configuration
 * ------------------------------------------------------------------
 * 1. To save every response directly to a Cloud Database in Excel/Sheet
 *    format, follow README.md to deploy google-apps-script/Code.gs and
 *    paste the Web App URL into CLOUD_WEBHOOK_URL below.
 * 2. Until CLOUD_WEBHOOK_URL is set, responses are saved locally in
 *    this browser so you can preview and export real .xlsx Excel files
 *    immediately from admin.html.
 */
window.PARTY_CONFIG = {
  // Event display details
  title: "Christmas Party",
  year: "2026",
  tagline: "Warm lights, good food, and festive cheer together!",
  dateText: "25 December 2026",
  timeText: "7:30 PM Onwards",
  venueText: "Society Common Lawn",

  // Paste your deployed Google Apps Script Web App URL here:
  // Example: "https://script.google.com/macros/s/AKfycb.../exec"
  CLOUD_WEBHOOK_URL: "https://script.google.com/macros/s/AKfycbxZIaHDSpaB7IWqRMn8FKglu0Aqb9_v2k6rO5s7nTjiXbeeTuoPapBJmUriQ-ZrRnOV/exec",

  // PIN required to open the Organizer Dashboard (admin.html)
  ADMIN_PIN: "2512",

  // Exact bungalow groups: A1-A3, B1-B8, C1-C13, D1-D4, E1-E7
  bungalowGroups: [
    { id: "A", label: "Block A", prefix: "A", start: 1, end: 3 },
    { id: "B", label: "Block B", prefix: "B", start: 1, end: 8 },
    { id: "C", label: "Block C", prefix: "C", start: 1, end: 13 },
    { id: "D", label: "Block D", prefix: "D", start: 1, end: 4 },
    { id: "E", label: "Block E", prefix: "E", start: 1, end: 7 }
  ],

  // Categorized Christmas Menu (all 16 requested items)
  menuCategories: [
    {
      name: "Feast & Starters",
      icon: "utensils",
      items: [
        { name: "Chicken Roasted", note: "Smoky & spiced", tag: "non-veg" },
        { name: "Paneer Roasted", note: "Chargrilled & fresh", tag: "veg" },
        { name: "Umbadiyu", note: "Winter earthen-pot special", tag: "veg" },
        { name: "Chinese (Noodles & Manchurian)", note: "Hot & tangy", tag: "veg" },
        { name: "Sing Chana", note: "Crispy munchies", tag: "veg" }
      ]
    },
    {
      name: "Drinks, Cake & Treats",
      icon: "sparkle",
      items: [
        { name: "Thums Up & Sprite", note: "Chilled fizz" },
        { name: "Fruit Juice (Slice or Maaza)", note: "Sweet & refreshing" },
        { name: "Chocolates for Kids", note: "Little festive joy" },
        { name: "Cake (2 kg)", note: "Christmas centerpiece" },
        { name: "Mineral Water", note: "Hydration ready" }
      ]
    },
    {
      name: "Party Essentials",
      icon: "check",
      items: [
        { name: "1 kg Nimbu", note: "Zesty finishing touch" },
        { name: "Disposable Plates", note: "Arranged" },
        { name: "Glass", note: "Arranged" },
        { name: "Spoons", note: "Arranged" },
        { name: "Tissue Papers", note: "Arranged" },
        { name: "Bin Bags", note: "Keep it clean" }
      ]
    }
  ]
};
