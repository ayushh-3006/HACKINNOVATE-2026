"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const database_js_1 = require("../config/database.js");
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
    if (!clerkUserId || !name || !email) {
        console.error("Usage: npm run provision:admin -- --clerk-user-id <clerk_id> --name <full_name> --email <email>");
        process.exitCode = 1;
        return;
    }
    const prisma = (0, database_js_1.getPrismaClient)();
    const staff = await prisma.staff.upsert({
        where: { clerkUserId },
        create: {
            clerkUserId,
            name,
            email: email.toLowerCase(),
            role: "ADMIN",
            isActive: true,
        },
        update: {
            name,
            email: email.toLowerCase(),
            role: "ADMIN",
            isActive: true,
        },
        select: {
            id: true,
            clerkUserId: true,
            name: true,
            email: true,
            role: true,
            isActive: true,
        },
    });
    console.log("Provisioned ADMIN staff record:", staff);
}
main()
    .catch((err) => {
    console.error("Failed to provision ADMIN staff:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
})
    .finally(async () => {
    await (0, database_js_1.disconnectDatabase)();
});
