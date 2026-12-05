// Creates FICTIONAL demonstration data and development accounts.
//   npm run db:seed
// Passwords come from SEED_ADMIN_PASSWORD / SEED_ORG_PASSWORD (min 12 characters). If unset, random
// passwords are generated and printed ONCE. Existing accounts are never modified. Never run in production.
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { PrismaClient, type ServiceCategory } from "@prisma/client";

if (process.env["NODE_ENV"] === "production") {
  console.error("Refusing to seed demonstration data in production.");
  process.exit(1);
}

const prisma = new PrismaClient();

interface DemoOrg {
  slug: string; // matches the frontend demonstration provider ids (p1..p6)
  accountEmail: string;
  name: string;
  category: ServiceCategory;
  location: string;
  description: string;
  hours: string;
  available: boolean;
  services: string[];
}

const FICTIONAL_CONTACT = "Not available — fictional provider";

const organizations: DemoOrg[] = [
  { slug: "p1", accountEmail: "selam-care@safeher.example", name: "Selam Care Centre", category: "MEDICAL", location: "Addis Ababa (sample district)", description: "A fictional one-stop centre offering compassionate medical consultations and wellbeing support.", hours: "Mon–Fri, 9:00–17:00 (sample)", available: true, services: ["Medical consultation", "Wellbeing assessment"] },
  { slug: "p2", accountEmail: "new-path-legal@safeher.example", name: "New Path Legal Support", category: "LEGAL", location: "Addis Ababa (sample district)", description: "A fictional legal aid service helping women explore their rights and available options.", hours: "Mon–Fri, 9:00–16:00 (sample)", available: true, services: ["Legal information", "Rights consultation"] },
  { slug: "p3", accountEmail: "hope-healing@safeher.example", name: "Hope & Healing Collective", category: "PSYCHOLOGICAL", location: "Adama (sample district)", description: "A fictional counselling service with individual emotional support and listening sessions.", hours: "Mon–Sat, 10:00–17:00 (sample)", available: true, services: ["Counselling session", "Emotional support"] },
  { slug: "p4", accountEmail: "safe-haven@safeher.example", name: "Safe Haven Women’s Centre", category: "PROTECTION", location: "Bahir Dar (sample district)", description: "A fictional protection service demonstrating safe accommodation and safety planning options.", hours: "By appointment (sample)", available: true, services: ["Shelter consultation", "Safety planning"] },
  { slug: "p5", accountEmail: "biruh-wellness@safeher.example", name: "Biruh Wellness Clinic", category: "MEDICAL", location: "Adama (sample district)", description: "A fictional women-focused clinic demonstrating access to supportive healthcare.", hours: "Mon–Fri, 8:30–16:30 (sample)", available: true, services: ["Healthcare appointment", "Medical consultation"] },
  { slug: "p6", accountEmail: "together-counselling@safeher.example", name: "Together Counselling Space", category: "PSYCHOLOGICAL", location: "Addis Ababa (sample district)", description: "A fictional, non-judgmental space for counselling and emotional wellbeing.", hours: "Tue–Sat, 9:00–17:00 (sample)", available: false, services: ["Counselling session", "Listening session"] },
];

const ADMIN_EMAIL = "admin@safeher.example";
const generated = () => randomBytes(12).toString("base64url");

function resolvePassword(name: string): { value: string; wasGenerated: boolean } {
  const fromEnv = process.env[name];
  if (fromEnv) {
    if (fromEnv.length < 12) {
      console.error(`${name} must be at least 12 characters.`);
      process.exit(1);
    }
    return { value: fromEnv, wasGenerated: false };
  }
  return { value: generated(), wasGenerated: true };
}

async function main(): Promise<void> {
  const adminPassword = resolvePassword("SEED_ADMIN_PASSWORD");
  const orgPassword = resolvePassword("SEED_ORG_PASSWORD");
  const printed: string[] = [];

  for (const org of organizations) {
    const record = await prisma.organization.upsert({
      where: { slug: org.slug },
      update: {},
      create: {
        slug: org.slug,
        name: org.name,
        category: org.category,
        location: org.location,
        description: org.description,
        hours: org.hours,
        contact: FICTIONAL_CONTACT,
        acceptingReferrals: org.available,
        isFictionalDemo: true,
      },
    });
    for (const service of org.services) {
      await prisma.supportService.upsert({
        where: { organizationId_name: { organizationId: record.id, name: service } },
        update: {},
        create: { organizationId: record.id, name: service, category: org.category, available: org.available },
      });
    }
    const existing = await prisma.user.findUnique({ where: { email: org.accountEmail } });
    if (!existing) {
      await prisma.user.create({
        data: {
          email: org.accountEmail,
          passwordHash: await hash(orgPassword.value),
          displayName: `${org.name} (demo account)`,
          role: "ORGANIZATION",
          organizationId: record.id,
        },
      });
      printed.push(`  ORGANIZATION  ${org.accountEmail}`);
    }
  }

  const admin = await prisma.user.findUnique({ where: { email: ADMIN_EMAIL } });
  if (!admin) {
    await prisma.user.create({
      data: {
        email: ADMIN_EMAIL,
        passwordHash: await hash(adminPassword.value),
        displayName: "SafeHer demo administrator",
        role: "ADMIN",
      },
    });
    printed.push(`  ADMIN         ${ADMIN_EMAIL}`);
  }

  console.log("Fictional demonstration data is in place.");
  if (printed.length === 0) {
    console.log("All demo accounts already existed; nothing changed and no passwords were set.");
    return;
  }
  console.log("New demo accounts:\n" + printed.join("\n"));
  if (adminPassword.wasGenerated && printed.some((line) => line.includes("ADMIN"))) {
    console.log(`\nAdmin password (shown once): ${adminPassword.value}`);
  }
  if (orgPassword.wasGenerated && printed.some((line) => line.includes("ORGANIZATION"))) {
    console.log(`Organization accounts password (shown once, same for all): ${orgPassword.value}`);
  }
  console.log("Sign in, then change these passwords. These accounts are for local development only.");
}

main()
  .catch((error: unknown) => {
    console.error("Seeding failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
