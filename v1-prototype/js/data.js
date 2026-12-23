/*
 * UW Marketplace sample listings.
 *
 * Every listing here is FICTIONAL sample data for a student project: the items,
 * prices, seller names, and dates are made up, and no sale has taken place.
 * Each one is marked isSample: true and labelled on its details page.
 *
 * Fields
 *   id          permanent; favorites and links use it, so never renumber
 *   title       specific item name
 *   price       asking price in dollars; 0 means free
 *   category    an id from CATEGORIES in js/catalog.js
 *   condition   a label from CONDITIONS in js/catalog.js
 *   courseCode  optional, e.g. "MATH 221"
 *   pickupArea  a label from PICKUP_AREAS in js/catalog.js (used by the filter)
 *   pickupSpot  approximate meeting place shown to buyers (a landmark, never an address)
 *   description short, useful details
 *   seller      fictional first name + last initial
 *   postedAt    sample posting date, used for "Newest" sorting
 *   imageFile   photo file name in assets/listings/, or "" for the "No photo" placeholder
 *
 * Adding photos: see assets/listings/README.md and assets/listings/MANIFEST.md.
 */

const SAMPLE_IMAGE_FOLDER = "assets/listings/";

window.marketplaceListings = [
    {
        id: 1,
        title: "CS 300 Java Textbook Bundle (2 books)",
        price: 45,
        category: "textbooks",
        condition: "Good",
        courseCode: "CS 300",
        pickupArea: "On Campus",
        pickupSpot: "Near the Computer Sciences building",
        description: "Two Java programming textbooks I used for CS 300. Light pencil marks in the first few chapters, spines intact, no missing pages.",
        seller: "Priya S.",
        postedAt: "2026-12-12T16:20:00Z",
        imageFile: "sample-01-cs300-java-textbooks.jpg"
    },
    {
        id: 2,
        title: "TI-84 Plus CE Graphing Calculator",
        price: 85,
        category: "electronics",
        condition: "Good",
        courseCode: "MATH 221",
        pickupArea: "On Campus",
        pickupSpot: "Near College Library",
        description: "Works perfectly and holds a charge for about a week. Comes with the charging cable and slide-on cover. A few scuffs on the back.",
        seller: "Daniel K.",
        postedAt: "2026-12-15T19:05:00Z",
        imageFile: "sample-02-ti84-plus-ce-calculator.jpg"
    },
    {
        id: 3,
        title: "Mesh Ergonomic Desk Chair",
        price: 40,
        category: "furniture",
        condition: "Used",
        courseCode: "",
        pickupArea: "Near Campus",
        pickupSpot: "Near Regent Street",
        description: "Adjustable height and armrests with lumbar support. The fabric on one armrest is worn, but the chair is sturdy. You'll need a car or a friend to carry it.",
        seller: "Marcus T.",
        postedAt: "2026-12-03T14:40:00Z",
        imageFile: "sample-03-mesh-desk-chair.jpg"
    },
    {
        id: 4,
        title: "Engineering Graph Paper Pads (pack of 3)",
        price: 9,
        category: "school-supplies",
        condition: "New",
        courseCode: "",
        pickupArea: "On Campus",
        pickupSpot: "Near Engineering Hall",
        description: "Three unopened pads of green engineering computation paper, 100 sheets each. Bought too many for the semester.",
        seller: "Hannah L.",
        postedAt: "2026-11-28T17:15:00Z",
        imageFile: "sample-04-graph-paper-pads.jpg"
    },
    {
        id: 5,
        title: "LED Desk Lamp with USB Charging Port",
        price: 12,
        category: "dorm-household",
        condition: "Like New",
        courseCode: "",
        pickupArea: "On Campus",
        pickupSpot: "Near the Lakeshore Path",
        description: "Three brightness levels and a flexible neck. The USB port on the base is handy for charging a phone overnight.",
        seller: "Sofia M.",
        postedAt: "2026-12-09T21:30:00Z",
        imageFile: "sample-05-led-desk-lamp.jpg"
    },
    {
        id: 6,
        title: "Sony WH-CH720N Wireless Headphones",
        price: 55,
        category: "electronics",
        condition: "Good",
        courseCode: "",
        pickupArea: "Near Campus",
        pickupSpot: "Near State Street",
        description: "Noise canceling works well for studying. Battery still lasts about 30 hours. Includes the original case and USB-C cable.",
        seller: "Ethan W.",
        postedAt: "2026-12-17T15:50:00Z",
        imageFile: "sample-06-sony-headphones.jpg"
    },
    {
        id: 7,
        title: "Calculus: Early Transcendentals (Stewart, 8th ed.)",
        price: 35,
        category: "textbooks",
        condition: "Good",
        courseCode: "MATH 221",
        pickupArea: "On Campus",
        pickupSpot: "Near Van Vleck Hall",
        description: "Hardcover. Some highlighting in chapters 2 and 3, otherwise clean. Also works for MATH 222.",
        seller: "Grace H.",
        postedAt: "2026-12-06T18:10:00Z",
        imageFile: "sample-07-stewart-calculus-textbook.jpg"
    },
    {
        id: 8,
        title: "Laptop Backpack (fits 15-inch laptops)",
        price: 25,
        category: "school-supplies",
        condition: "Good",
        courseCode: "",
        pickupArea: "Off Campus",
        pickupSpot: "Near the Capitol Square",
        description: "Padded laptop sleeve, water bottle pocket, and a luggage strap. Zippers all work. Small stain on the bottom.",
        seller: "Noah P.",
        postedAt: "2026-11-30T20:25:00Z",
        imageFile: "sample-08-laptop-backpack.jpg"
    },
    {
        id: 9,
        title: "Organic Chemistry Textbook (Klein, 4th ed.)",
        price: 50,
        category: "textbooks",
        condition: "Like New",
        courseCode: "CHEM 343",
        pickupArea: "On Campus",
        pickupSpot: "Near the Chemistry building",
        description: "Barely used, no writing inside. Comes with the unused solutions manual.",
        seller: "Aisha B.",
        postedAt: "2026-12-18T16:45:00Z",
        imageFile: "sample-09-klein-organic-chemistry.jpg"
    },
    {
        id: 10,
        title: "Principles of Microeconomics (Mankiw)",
        price: 0,
        category: "textbooks",
        condition: "Used",
        courseCode: "ECON 101",
        pickupArea: "Off Campus",
        pickupSpot: "Near Monroe Street",
        description: "Older edition with highlighting throughout. Still useful for practice problems. Free to whoever can pick it up first.",
        seller: "Liam C.",
        postedAt: "2026-12-01T22:00:00Z",
        imageFile: "sample-10-mankiw-microeconomics.jpg"
    },
    {
        id: 11,
        title: "24-inch Dell Monitor with HDMI Cable",
        price: 70,
        category: "electronics",
        condition: "Good",
        courseCode: "",
        pickupArea: "Near Campus",
        pickupSpot: "Near Camp Randall Stadium",
        description: "1080p, adjustable stand, no dead pixels. Great as a second screen for coding or writing papers.",
        seller: "Mei Z.",
        postedAt: "2026-12-13T17:35:00Z",
        imageFile: "sample-11-dell-24-monitor.jpg"
    },
    {
        id: 12,
        title: "TI-30XS MultiView Scientific Calculator",
        price: 14,
        category: "electronics",
        condition: "Good",
        courseCode: "PHYSICS 201",
        pickupArea: "On Campus",
        pickupSpot: "Near Chamberlin Hall",
        description: "Solar and battery powered. Allowed on most exams that don't permit graphing calculators.",
        seller: "Owen F.",
        postedAt: "2026-12-10T15:20:00Z",
        imageFile: "sample-12-ti30xs-calculator.jpg"
    },
    {
        id: 13,
        title: "White 5-Shelf Bookcase",
        price: 22,
        category: "furniture",
        condition: "Good",
        courseCode: "",
        pickupArea: "Off Campus",
        pickupSpot: "Near Willy Street",
        description: "About 6 feet tall. Already assembled, so you'll need a car or a truck. One shelf has a small chip on the edge.",
        seller: "Chloe D.",
        postedAt: "2026-11-26T19:40:00Z",
        imageFile: "sample-13-white-bookcase.jpg"
    },
    {
        id: 14,
        title: "Full-Size Futon with Black Cover",
        price: 80,
        category: "furniture",
        condition: "Good",
        courseCode: "",
        pickupArea: "Near Campus",
        pickupSpot: "Near Langdon Street",
        description: "Folds flat into a bed. Metal frame with a washable cover. Must be picked up by December 22.",
        seller: "Ryan J.",
        postedAt: "2026-12-05T16:00:00Z",
        imageFile: "sample-14-futon.jpg"
    },
    {
        id: 15,
        title: "Compact Mini Fridge (3.1 cu ft)",
        price: 60,
        category: "dorm-household",
        condition: "Like New",
        courseCode: "",
        pickupArea: "On Campus",
        pickupSpot: "Near Union South",
        description: "Small freezer compartment and an adjustable thermostat. Quiet enough for a dorm room. Cleaned and defrosted.",
        seller: "Isabel G.",
        postedAt: "2026-12-19T18:30:00Z",
        imageFile: "sample-15-mini-fridge.jpg"
    },
    {
        id: 16,
        title: "700 W Microwave",
        price: 25,
        category: "dorm-household",
        condition: "Good",
        courseCode: "",
        pickupArea: "Near Campus",
        pickupSpot: "Near the Kohl Center",
        description: "Works fine, turntable included. Fits on a small counter or the top of a mini fridge.",
        seller: "Tyler N.",
        postedAt: "2026-12-08T20:15:00Z",
        imageFile: "sample-16-microwave.jpg"
    },
    {
        id: 17,
        title: "Plastic Storage Bins with Lids (set of 4)",
        price: 0,
        category: "dorm-household",
        condition: "Used",
        courseCode: "",
        pickupArea: "On Campus",
        pickupSpot: "Near the Lakeshore Path",
        description: "Clear bins that slide under a dorm bed. One lid is cracked but still closes. Free, I'm moving out.",
        seller: "Fatima A.",
        postedAt: "2026-12-16T14:55:00Z",
        imageFile: "sample-17-storage-bins.jpg"
    },
    {
        id: 18,
        title: "Lab Coat (size M) and Splash Goggles",
        price: 15,
        category: "school-supplies",
        condition: "New",
        courseCode: "CHEM 103",
        pickupArea: "On Campus",
        pickupSpot: "Near the Chemistry building",
        description: "Bought for general chemistry lab but ended up with a spare set. Coat still has the tags on.",
        seller: "Ben O.",
        postedAt: "2026-11-24T21:10:00Z",
        imageFile: "sample-18-lab-coat-goggles.jpg"
    },
    {
        id: 19,
        title: "Trek FX 2 Hybrid Bike (medium frame)",
        price: 220,
        category: "bicycles",
        condition: "Good",
        courseCode: "",
        pickupArea: "Off Campus",
        pickupSpot: "Near Vilas Park",
        description: "Fits riders about 5'6\" to 5'11\". Tuned up in September with new brake pads. Comes with a rear rack.",
        seller: "Zoe V.",
        postedAt: "2026-12-14T17:00:00Z",
        imageFile: "sample-19-trek-hybrid-bike.jpg"
    },
    {
        id: 20,
        title: "Kryptonite U-Lock with Cable",
        price: 20,
        category: "bicycles",
        condition: "Like New",
        courseCode: "",
        pickupArea: "On Campus",
        pickupSpot: "Near Memorial Union",
        description: "Includes two keys and a 4-foot cable for the front wheel. Mounting bracket included.",
        seller: "Lucas E.",
        postedAt: "2026-12-02T15:45:00Z",
        imageFile: "sample-20-kryptonite-u-lock.jpg"
    },
    {
        id: 21,
        title: "Columbia Winter Parka (women's M)",
        price: 65,
        category: "clothing",
        condition: "Like New",
        courseCode: "",
        pickupArea: "Near Campus",
        pickupSpot: "Near Gorham Street",
        description: "Warm, waterproof, with a removable hood. Worn one winter. Dark green.",
        seller: "Nora Y.",
        postedAt: "2026-12-11T19:25:00Z",
        imageFile: "sample-21-winter-parka.jpg"
    },
    {
        id: 22,
        title: "Insulated Winter Boots (men's 10)",
        price: 30,
        category: "clothing",
        condition: "Good",
        courseCode: "",
        pickupArea: "On Campus",
        pickupSpot: "Near Bascom Hill",
        description: "Rated for cold weather and good on icy sidewalks. Some salt marks on the leather, soles in great shape.",
        seller: "Samuel R.",
        postedAt: "2026-11-29T16:35:00Z",
        imageFile: "sample-22-winter-boots.jpg"
    },
    {
        id: 23,
        title: "Catan Board Game (complete)",
        price: 18,
        category: "other",
        condition: "Good",
        courseCode: "",
        pickupArea: "Near Campus",
        pickupSpot: "Near State Street",
        description: "All pieces counted and bagged. Box corners are a little worn.",
        seller: "Leah U.",
        postedAt: "2026-12-04T22:20:00Z",
        imageFile: "sample-23-catan-board-game.jpg"
    },
    {
        id: 24,
        title: "Moving Boxes and Packing Paper",
        price: 0,
        category: "other",
        condition: "Used",
        courseCode: "",
        pickupArea: "Off Campus",
        pickupSpot: "Near East Washington Avenue",
        description: "About 12 flattened boxes in different sizes plus a stack of packing paper. Free, just take them all.",
        seller: "Jonah I.",
        postedAt: "2026-12-07T18:50:00Z",
        imageFile: "sample-24-moving-boxes.jpg"
    }
].map(function (listing) {
    // Every page reads listing.image; build it from imageFile and mark the listing as a sample.
    return Object.assign({}, listing, {
        image: listing.imageFile ? SAMPLE_IMAGE_FOLDER + listing.imageFile : "",
        isSample: true
    });
});
