/**
 * Seeds 120 mock Indian female host profiles for demo/showcase purposes.
 * Run with: pnpm --filter @workspace/scripts run seed-hosts
 *
 * Creates entries in:
 *   - users        (Postgres) — for discover feed + call matching
 *   - user_kyc     (Postgres) — status=verified so hosts appear in random calls
 */
import { db, pool, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

// ── 150 authentic Indian female first names (all regions) ─────────────────────
const FIRST_NAMES = [
  // North India (Hindi belt)
  "Priya", "Neha", "Anjali", "Pooja", "Riya", "Shruti", "Nisha", "Divya",
  "Ananya", "Komal", "Rekha", "Sunita", "Meera", "Sapna", "Deepika",
  "Simran", "Kritika", "Pallavi", "Mansi", "Tanvi", "Garima", "Rashmi",
  "Swati", "Monika", "Lata", "Shilpa", "Preeti", "Aarti", "Sonia", "Reena",
  "Kavya", "Jyoti", "Seema", "Renu", "Archana", "Vandana", "Sangeeta",
  "Kiran", "Mamta", "Isha", "Saloni", "Dimple", "Muskan", "Chanchal",
  "Khushi", "Megha", "Shriya", "Nandini", "Pinky", "Heena", "Roshni",
  // South India (Tamil / Telugu / Kannada / Malayalam)
  "Lakshmi", "Kavitha", "Meenakshi", "Deepa", "Revathi", "Pavithra",
  "Anitha", "Lavanya", "Vaishnavi", "Sindhu", "Harini", "Keerthi",
  "Sowmya", "Nandhini", "Ramya", "Aishwarya", "Dhanya", "Preethi",
  "Supriya", "Nandita", "Swathi", "Rohini", "Saranya", "Gayathri",
  "Mythili", "Jayalakshmi", "Usha", "Malathi", "Padmavathi", "Sujatha",
  "Hema", "Vijaya", "Shanthi", "Geetha", "Vasantha", "Aruna", "Ambika",
  "Anusha", "Bhavana", "Chitra", "Divyashree", "Eswari", "Gomathi",
  // East India (Bengali / Odia / Assamese)
  "Piyali", "Susmita", "Rupa", "Mitali", "Jayashree", "Sujata",
  "Namita", "Tanushree", "Sangita", "Bandhana", "Mandira", "Debarati",
  "Payal", "Trisha", "Barnali", "Rimjhim", "Moumita", "Ankita",
  "Trishna", "Barsha", "Dhriti", "Ritika", "Shreyoshi", "Supriti",
  // West India (Marathi / Gujarati / Rajasthani)
  "Madhuri", "Prajakta", "Aditi", "Rutuja", "Sanika", "Varsha",
  "Tejaswini", "Kalyani", "Nidhi", "Riddhi", "Siddhi", "Sampada",
  "Mrunali", "Snehal", "Shubhangi", "Ashwini", "Vrushali", "Pranali",
  "Asmita", "Pranjali", "Rujuta", "Swapnali", "Manali", "Sonali",
  // Muslim / Urdu
  "Fatima", "Zeenat", "Noor", "Shabana", "Farida", "Rukhsar",
  "Aaliya", "Sana", "Hina", "Zara", "Mariam", "Aisha", "Reshma",
  // Modern / pan-Indian
  "Ishita", "Ahana", "Anika", "Kiara", "Myra", "Pari", "Radhika",
  "Yukti", "Navya", "Tanya", "Anushka", "Prachi", "Shweta", "Nikita",
  "Srishti", "Manisha", "Shikha", "Arshi", "Disha", "Puja", "Mihika",
];

// ── 60 authentic Indian last names ────────────────────────────────────────────
const LAST_NAMES = [
  "Sharma", "Singh", "Patel", "Gupta", "Verma", "Yadav", "Joshi",
  "Chauhan", "Tiwari", "Pandey", "Mishra", "Sinha", "Kapoor",
  "Malhotra", "Mehta", "Shah", "Reddy", "Nair", "Pillai", "Iyer",
  "Rao", "Krishnan", "Menon", "Chaudhary", "Agarwal", "Khanna",
  "Saxena", "Dubey", "Shukla", "Chatterjee", "Banerjee", "Das",
  "Bose", "Roy", "Chakraborty", "Mukherjee", "Sen", "Ghosh",
  "Desai", "Kulkarni", "Patil", "Kadam", "Shinde", "Bhat",
  "Shetty", "Nayak", "Hegde", "Thakur", "Tripathi", "Srivastava",
  "Kumar", "Kaur", "Devi", "Khan", "Ansari", "Begum",
  "Dixit", "Bhatt", "Goyal", "Rajput",
];

// ── 35 Indian cities across all states ────────────────────────────────────────
const CITIES = [
  "Mumbai, Maharashtra",       "Delhi",                      "Bengaluru, Karnataka",
  "Chennai, Tamil Nadu",       "Hyderabad, Telangana",       "Kolkata, West Bengal",
  "Pune, Maharashtra",         "Ahmedabad, Gujarat",         "Jaipur, Rajasthan",
  "Surat, Gujarat",            "Lucknow, Uttar Pradesh",     "Kanpur, Uttar Pradesh",
  "Nagpur, Maharashtra",       "Indore, Madhya Pradesh",     "Bhopal, Madhya Pradesh",
  "Visakhapatnam, Andhra",     "Patna, Bihar",               "Vadodara, Gujarat",
  "Ludhiana, Punjab",          "Agra, Uttar Pradesh",        "Nashik, Maharashtra",
  "Faridabad, Haryana",        "Rajkot, Gujarat",            "Amritsar, Punjab",
  "Ranchi, Jharkhand",         "Coimbatore, Tamil Nadu",     "Madurai, Tamil Nadu",
  "Kochi, Kerala",             "Thiruvananthapuram, Kerala", "Vijayawada, Andhra",
  "Guwahati, Assam",           "Chandigarh",                 "Bhubaneswar, Odisha",
  "Mysuru, Karnataka",         "Mangaluru, Karnataka",
];

// ── 20 realistic Hinglish bios ─────────────────────────────────────────────────
const BIOS = [
  "Love to chat and vibe with new people! Music and dancing make my world go round 🎵",
  "Chai lover and total bookworm 📚 Let's have fun conversations — life's too short for boring talks!",
  "Yoga and meditation are my thing. Here to connect and spread good vibes ✨",
  "Foodie who loves exploring different cuisines. Let's talk about food and life 🍜",
  "Dancing is my therapy 💃 Always up for a good laugh and genuine connections!",
  "Software engineer by day, classical dancer by night 💻 Love deep interesting conversations!",
  "Passionate about art, music and all things creative. Let's vibe together 🎨",
  "Travel is my first love 🌍 Every conversation is a new adventure. Let's explore!",
  "Fitness freak and total Bollywood buff ❤️ Here to meet amazing people!",
  "Life is too short for boring talks. Let's make every conversation count ☀️",
  "Fashion and beauty girl 💄 Love talking style, trends and all things pretty!",
  "Kathak dancer and classical music lover 🎶 Culture and traditions make me who I am!",
  "Aspiring chef with a passion for cooking and experimenting in the kitchen 🍳",
  "Desi girl with modern vibes. Love sports, movies and endless chai ☕",
  "Storyteller and dreamer 🌙 Every person has an interesting story — I want to hear yours!",
  "Happy soul who believes laughter is the best medicine 😄 Let's have fun!",
  "Into Bollywood, cricket and random road trips. Always up for great conversation!",
  "Nature and wildlife lover 🌿 Trekking, photography and finding beauty in small things.",
  "Engineer, traveller, coffee addict ☕ Here to meet interesting souls from all over India!",
  "Dil se positive! Spreading joy and making real connections one conversation at a time 🌸",
];

// ── Interest sets (15 combinations) ───────────────────────────────────────────
const INTERESTS: string[][] = [
  ["Dancing", "Music", "Fashion"],
  ["Yoga", "Meditation", "Cooking"],
  ["Bollywood", "Movies", "Books"],
  ["Travel", "Photography", "Art"],
  ["Cricket", "Badminton", "Fitness"],
  ["Cooking", "Food", "Chai"],
  ["Classical Dance", "Music", "Culture"],
  ["Technology", "Gaming", "Science"],
  ["Shopping", "Beauty", "Fashion"],
  ["Nature", "Trekking", "Wildlife"],
  ["Reading", "Writing", "Poetry"],
  ["Fitness", "Gym", "Nutrition"],
  ["Music", "Singing", "Karaoke"],
  ["Art", "Painting", "Design"],
  ["Movies", "Web Series", "OTT"],
];

// ── Helper functions ───────────────────────────────────────────────────────────
function pick<T>(arr: T[], i: number): T { return arr[i % arr.length]; }
function rand(min: number, max: number): number { return Math.floor(Math.random() * (max - min + 1)) + min; }
function randFloat(min: number, max: number): number { return parseFloat((Math.random() * (max - min) + min).toFixed(2)); }
function fakeUid(i: number): string {
  return `mock_host_${i.toString().padStart(3, "0")}_${Math.random().toString(36).slice(2, 10)}`;
}

// ── Main seeder ────────────────────────────────────────────────────────────────
async function main() {
  const TOTAL = 120;
  console.log(`\n🌸  Seeding ${TOTAL} Indian female host profiles...\n`);

  // Check existing mock hosts so re-runs are safe
  const existing = await db
    .select({ firebaseUid: usersTable.firebaseUid })
    .from(usersTable)
    .where(eq(usersTable.gender, "female"));
  const existingFake = new Set(existing.filter((u) => u.firebaseUid.startsWith("mock_")).map((u) => u.firebaseUid));
  if (existingFake.size >= TOTAL) {
    console.log(`✅  Already have ${existingFake.size} mock hosts. Nothing to do.`);
    process.exit(0);
  }

  let inserted = 0;
  let errors   = 0;

  for (let i = 0; i < TOTAL; i++) {
    const firstName = pick(FIRST_NAMES, i);
    const lastName  = pick(LAST_NAMES,  i % LAST_NAMES.length + (i > 60 ? 5 : 0));
    const fullName  = `${firstName} ${lastName}`;
    const uid       = fakeUid(i);
    const age       = rand(18, 27);
    const city      = pick(CITIES, i);
    const photoIdx  = (i % 70) + 1;
    const photoUrl  = `https://randomuser.me/api/portraits/women/${photoIdx}.jpg`;
    const avgRating = Math.min(5.0, randFloat(4.0, 5.2));
    const ratingCount = rand(30, 350);
    const level       = rand(1, 8);
    const totalCalls  = rand(40, 700);
    // 70% online so app feels lively
    const isOnline    = Math.random() < 0.70;

    try {
      await db.insert(usersTable).values({
        firebaseUid:            uid,
        displayName:            fullName,
        email:                  `${uid}@mock.flinkaroha.internal`,
        gender:                 "female",
        age,
        bio:                    pick(BIOS, i),
        photoUrl,
        location:               pick(CITIES, i),
        interests:              pick(INTERESTS, i),
        isOnline,
        avgRating,
        ratingCount,
        level,
        totalCalls,
        acceptGuestCalls:       true,
        callRatePerMinute:      45,
        randomCallCards:        1,
        emailVerified:          true,
        hasCompletedFirstAction: true,
      });

      // KYC verified → host eligible for random call matching
      await pool.query(
        `INSERT INTO user_kyc (firebase_uid, full_name, bank_account_number, ifsc_code, pan_number, status)
         VALUES ($1, $2, $3, $4, $5, 'verified')
         ON CONFLICT (firebase_uid) DO NOTHING`,
        [uid, fullName, "000000000000", "MOCK0000001", "MOCKP0000F"]
      );

      inserted++;
      if ((i + 1) % 20 === 0 || i === TOTAL - 1) {
        console.log(`  ✓  ${i + 1}/${TOTAL}  — latest: ${fullName}, ${city}, online=${isOnline}`);
      }
    } catch (err) {
      errors++;
      console.error(`  ✗  ${fullName} (${uid}): ${(err as Error).message?.slice(0, 80)}`);
    }
  }

  console.log(`\n✅  Seeding complete: ${inserted} inserted, ${errors} errors.\n`);
  process.exit(0);
}

main().catch((err) => {
  console.error("\n❌  Fatal:", err);
  process.exit(1);
});
