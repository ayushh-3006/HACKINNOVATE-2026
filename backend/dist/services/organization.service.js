"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ADMIN_ORGANIZATION_SELECT = exports.PUBLIC_ORGANIZATION_SELECT = void 0;
exports.slugifyOrganizationName = slugifyOrganizationName;
exports.resolveActiveOrganization = resolveActiveOrganization;
exports.listPublicOrganizations = listPublicOrganizations;
exports.getPublicOrganization = getPublicOrganization;
exports.registerOrganization = registerOrganization;
exports.getMyOrganization = getMyOrganization;
exports.updateMyOrganization = updateMyOrganization;
const client_1 = require("@prisma/client");
const database_js_1 = require("../config/database.js");
const AppError_js_1 = require("../utils/AppError.js");
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
exports.PUBLIC_ORGANIZATION_SELECT = {
    id: true,
    name: true,
    slug: true,
    businessType: true,
    address: true,
    isActive: true,
    createdAt: true,
    _count: {
        select: {
            services: { where: { isActive: true } },
            counters: { where: { isActive: true } },
        },
    },
};
exports.ADMIN_ORGANIZATION_SELECT = {
    id: true,
    name: true,
    slug: true,
    businessType: true,
    ownerName: true,
    businessEmail: true,
    contactPhone: true,
    address: true,
    isActive: true,
    createdAt: true,
    updatedAt: true,
};
function slugifyOrganizationName(name) {
    return name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 80);
}
async function resolveActiveOrganization(filter) {
    const prisma = (0, database_js_1.getPrismaClient)();
    if (!filter.organizationId && !filter.orgSlug) {
        return null;
    }
    const org = await prisma.organization.findFirst({
        where: {
            ...(filter.organizationId ? { id: filter.organizationId } : {}),
            ...(filter.orgSlug ? { slug: filter.orgSlug.trim().toLowerCase() } : {}),
            isActive: true,
        },
        select: exports.PUBLIC_ORGANIZATION_SELECT,
    });
    if (!org) {
        throw new AppError_js_1.AppError("Organization not found", 404, "ORGANIZATION_NOT_FOUND");
    }
    return org;
}
async function listPublicOrganizations(query) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const searchTerm = query.search?.trim();
    return prisma.organization.findMany({
        where: {
            isActive: true,
            ...(query.businessType ? { businessType: query.businessType } : {}),
            ...(searchTerm
                ? {
                    OR: [
                        { name: { contains: searchTerm, mode: "insensitive" } },
                        { slug: { contains: searchTerm, mode: "insensitive" } },
                        { address: { contains: searchTerm, mode: "insensitive" } },
                    ],
                }
                : {}),
        },
        orderBy: [{ name: "asc" }, { createdAt: "asc" }],
        select: exports.PUBLIC_ORGANIZATION_SELECT,
    });
}
async function getPublicOrganization(identifier) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const trimmed = identifier.trim();
    const where = UUID_REGEX.test(trimmed)
        ? { id: trimmed, isActive: true }
        : { slug: trimmed.toLowerCase(), isActive: true };
    const org = await prisma.organization.findFirst({
        where,
        select: exports.PUBLIC_ORGANIZATION_SELECT,
    });
    if (!org) {
        throw new AppError_js_1.AppError("Organization not found", 404, "ORGANIZATION_NOT_FOUND");
    }
    return org;
}
async function registerOrganization(clerkUserId, input) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const resolvedSlug = input.slug ?? slugifyOrganizationName(input.name);
    const normalizedEmail = input.businessEmail.trim().toLowerCase();
    if (resolvedSlug.length < 2) {
        throw new AppError_js_1.AppError("Organization slug must contain at least 2 alphanumeric characters", 400, "INVALID_SLUG");
    }
    try {
        return await prisma.$transaction(async (tx) => {
            const existingMembership = await tx.staff.findUnique({
                where: { clerkUserId },
                select: { id: true, organizationId: true },
            });
            if (existingMembership) {
                throw new AppError_js_1.AppError("Authenticated user already belongs to an organization", 409, "USER_ALREADY_REGISTERED");
            }
            const [existingSlug, existingEmail] = await Promise.all([
                tx.organization.findUnique({
                    where: { slug: resolvedSlug },
                    select: { id: true },
                }),
                tx.organization.findUnique({
                    where: { businessEmail: normalizedEmail },
                    select: { id: true },
                }),
            ]);
            if (existingSlug) {
                throw new AppError_js_1.AppError("An organization with this slug already exists", 409, "ORG_SLUG_CONFLICT");
            }
            if (existingEmail) {
                throw new AppError_js_1.AppError("An organization with this business email already exists", 409, "ORG_EMAIL_CONFLICT");
            }
            const organization = await tx.organization.create({
                data: {
                    name: input.name,
                    slug: resolvedSlug,
                    businessType: input.businessType,
                    ownerName: input.ownerName,
                    businessEmail: normalizedEmail,
                    contactPhone: input.contactPhone,
                    address: input.address ?? null,
                    isActive: true,
                },
                select: exports.ADMIN_ORGANIZATION_SELECT,
            });
            const staff = await tx.staff.create({
                data: {
                    organizationId: organization.id,
                    clerkUserId,
                    name: input.ownerName,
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
                    createdAt: true,
                    updatedAt: true,
                },
            });
            return { organization, staff };
        }, { maxWait: 10000, timeout: 20000 });
    }
    catch (err) {
        if (err instanceof client_1.Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
            throw new AppError_js_1.AppError("Organization slug, email, or owner membership already exists", 409, "ORGANIZATION_CONFLICT");
        }
        throw err;
    }
}
async function getMyOrganization(organizationId) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const org = await prisma.organization.findUnique({
        where: { id: organizationId },
        select: exports.ADMIN_ORGANIZATION_SELECT,
    });
    if (!org) {
        throw new AppError_js_1.AppError("Organization not found", 404, "ORGANIZATION_NOT_FOUND");
    }
    return org;
}
async function updateMyOrganization(organizationId, input) {
    const prisma = (0, database_js_1.getPrismaClient)();
    if (input.businessEmail !== undefined) {
        const normalizedEmail = input.businessEmail.trim().toLowerCase();
        const conflict = await prisma.organization.findUnique({
            where: { businessEmail: normalizedEmail },
            select: { id: true },
        });
        if (conflict && conflict.id !== organizationId) {
            throw new AppError_js_1.AppError("An organization with this business email already exists", 409, "ORG_EMAIL_CONFLICT");
        }
    }
    return prisma.organization.update({
        where: { id: organizationId },
        data: {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.businessType !== undefined ? { businessType: input.businessType } : {}),
            ...(input.ownerName !== undefined ? { ownerName: input.ownerName } : {}),
            ...(input.businessEmail !== undefined
                ? { businessEmail: input.businessEmail.trim().toLowerCase() }
                : {}),
            ...(input.contactPhone !== undefined ? { contactPhone: input.contactPhone } : {}),
            ...(input.address !== undefined ? { address: input.address } : {}),
        },
        select: exports.ADMIN_ORGANIZATION_SELECT,
    });
}
