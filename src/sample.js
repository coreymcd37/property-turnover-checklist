// Fictional sample inspection for demoing the checklist. No real addresses or people.

export const SAMPLE_INSPECTION = {
  header: {
    address: "418 Alder Court",
    unit: "2B",
    inspectionType: "move-out",
    date: "2026-06-12",
    inspector: "Jordan Lee",
    tenants: "Sam Rivera, Casey Nguyen",
    utilities:
      "Electric meter 48213 kWh, gas meter 1190 ccf, water meter 0762 gal. Returned: 2 entry keys, 1 mailbox key, 1 garage remote. Forwarding address on file.",
  },
  rooms: [
    {
      name: "Exterior & Entry",
      notes: "Porch swept and clear.",
      items: [
        ["Front door, lock & hardware", "good", "", null],
        ["Entry light & doorbell", "good", "", null],
        ["Walkway, steps & railings", "fair", "Minor scuffs on bottom step.", null],
        ["Exterior walls & siding", "good", "", null],
        ["Windows & screens", "good", "", null],
        ["Mailbox & house numbers", "good", "", null],
      ],
    },
    {
      name: "Living Area",
      notes: "",
      items: [
        ["Walls & ceiling", "fair", "Nail holes from picture hanging; patch and touch up.", 45],
        ["Flooring / carpet", "repair", "Carpet stain near sofa, about 2 ft across. Needs professional cleaning.", 120],
        ["Windows, blinds & screens", "good", "", null],
        ["Doors & hardware", "good", "", null],
        ["Light fixtures & switches", "good", "", null],
        ["Outlets & smoke detector", "good", "Detector tested, battery OK.", null],
      ],
    },
    {
      name: "Kitchen",
      notes: "Appliances clean inside and out.",
      items: [
        ["Walls, ceiling & flooring", "good", "", null],
        ["Cabinets & drawers", "fair", "One drawer slide sticks.", 35],
        ["Countertops", "good", "", null],
        ["Sink, faucet & disposal", "good", "", null],
        ["Refrigerator", "good", "", null],
        ["Range / oven & hood", "repair", "Left front burner does not ignite.", 85],
        ["Dishwasher", "good", "", null],
        ["Outlets & lighting", "good", "", null],
      ],
    },
    {
      name: "Bedroom 1",
      notes: "",
      items: [
        ["Walls & ceiling", "good", "", null],
        ["Flooring / carpet", "good", "", null],
        ["Windows, blinds & screens", "repair", "Screen torn at lower corner.", 40],
        ["Closet doors & shelving", "good", "", null],
        ["Doors & hardware", "good", "", null],
        ["Outlets, switches & smoke detector", "good", "", null],
      ],
    },
    {
      name: "Bedroom 2",
      notes: "Used as an office.",
      items: [
        ["Walls & ceiling", "good", "", null],
        ["Flooring / carpet", "good", "", null],
        ["Windows, blinds & screens", "good", "", null],
        ["Closet doors & shelving", "good", "", null],
        ["Doors & hardware", "fair", "Door stop missing.", 8],
        ["Outlets, switches & smoke detector", "good", "", null],
      ],
    },
    {
      name: "Bathroom 1",
      notes: "",
      items: [
        ["Walls, ceiling & flooring", "good", "", null],
        ["Toilet", "good", "", null],
        ["Sink, vanity & mirror", "good", "", null],
        ["Tub / shower & fixtures", "fair", "Caulk along tub edge is discolored.", 30],
        ["Exhaust fan", "good", "", null],
        ["Towel bars & accessories", "good", "", null],
      ],
    },
    {
      name: "Laundry / Utilities",
      notes: "",
      items: [
        ["Washer & dryer hookups", "na", "No in-unit laundry.", null],
        ["Water heater", "good", "", null],
        ["Furnace / HVAC & filter", "good", "Filter replaced this month.", null],
        ["Electrical panel", "good", "", null],
        ["Utility sinks & drains", "na", "", null],
        ["Ventilation & lighting", "", "", null],
      ],
    },
  ],
};
