"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const database_js_1 = require("../config/database.js");
const organization_service_js_1 = require("../services/organization.service.js");
function readArg(flag) {
    const index = process.argv.indexOf(flag);
    if (index === -1 || index + 1 >= process.argv.length) {
        return undefined;
    }
    return process.argv[index + 1]?.trim();
}
async function main() {
    const clerkUserId = readArg("--clerk-user-id") ?? process.env.ADMIN_CLERK_USER_ID?.trim();
    const name = readArg("--name") ?? process.env.ADMIN_NAME?.trim();
    const email = readArg("--email") ?? process.env.ADMIN_EMAIL?.trim();
    const orgName = readArg("--org-name") ?? process.env.ADMIN_ORG_NAME?.trim() ?? "CityCare Clinic";
    const orgSlug = readArg("--org-slug") ??
        process.env.ADMIN_ORG_SLUG?.trim() ??
        (0, organization_service_js_1.slugifyOrganizationName)(orgName);
    const businessType = readArg("--business-type") ?? "CLINIC";
    if (!clerkUserId || !name || !email) {
        console.error("Usage: npm run provision:admin -- --clerk-user-id <clerk_id> --name <full_name> --email <email> [--org-name <org_name>] [--org-slug <slug>] [--business-type <CLINIC|HOSPITAL|...>]");
        process.exitCode = 1;
        return;
    }
    const normalizedEmail = email.toLowerCase();
    const prisma = (0, database_js_1.getPrismaClient)();
    const organization = await prisma.organization.upsert({
        where: { slug: orgSlug },
        create: {
            name: orgName,
            slug: orgSlug,
            businessType,
            ownerName: name,
            businessEmail: normalizedEmail,
            contactPhone: "+919000000000",
            isActive: true,
        },
        update: {},
        select: { id: true, name: true, slug: true, businessType: true },
    });
    const staff = await prisma.staff.upsert({
        where: { clerkUserId },
        create: {
            organizationId: organization.id,
            clerkUserId,
            name,
            email: normalizedEmail,
            role: "ADMIN",
            isActive: true,
        },
        update: {
            organizationId: organization.id,
            name,
            email: normalizedEmail,
            role: "ADMIN",
            isActive: true,
        },
        select: {
            id: true,
            organizationId: true,
            clerkUserId: true,
            name: true,
            email: true,
            role: true,
            isActive: true,
        },
    });
    console.log("Provisioned organization & ADMIN staff record:", { organization, staff });
}
main()
    .catch((err) => {
    console.error("Failed to provision ADMIN staff:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
})
    .finally(async () => {
    await (0, database_js_1.disconnectDatabase)();
});
