"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.listOrganizationsController = listOrganizationsController;
exports.getOrganizationController = getOrganizationController;
exports.listOrganizationServicesController = listOrganizationServicesController;
exports.listOrganizationCountersController = listOrganizationCountersController;
exports.registerOrganizationController = registerOrganizationController;
exports.getMyOrganizationController = getMyOrganizationController;
exports.updateMyOrganizationController = updateMyOrganizationController;
const auth_js_1 = require("../middleware/auth.js");
const counterService = __importStar(require("../services/counter.service.js"));
const organizationService = __importStar(require("../services/organization.service.js"));
const serviceService = __importStar(require("../services/service.service.js"));
const AppError_js_1 = require("../utils/AppError.js");
async function listOrganizationsController(_req, res, next) {
    try {
        const query = res.locals.validatedQuery ?? {};
        const organizations = await organizationService.listPublicOrganizations(query);
        res.status(200).json({ success: true, data: organizations });
    }
    catch (err) {
        next(err);
    }
}
async function getOrganizationController(req, res, next) {
    try {
        const organization = await organizationService.getPublicOrganization(req.params.id);
        res.status(200).json({ success: true, data: organization });
    }
    catch (err) {
        next(err);
    }
}
async function listOrganizationServicesController(req, res, next) {
    try {
        const organization = await organizationService.getPublicOrganization(req.params.id);
        const services = await serviceService.listActiveServices({ organizationId: organization.id });
        res.status(200).json({ success: true, data: services });
    }
    catch (err) {
        next(err);
    }
}
async function listOrganizationCountersController(req, res, next) {
    try {
        const organization = await organizationService.getPublicOrganization(req.params.id);
        const counters = await counterService.listActiveCounters({ organizationId: organization.id });
        res.status(200).json({ success: true, data: counters });
    }
    catch (err) {
        next(err);
    }
}
async function registerOrganizationController(req, res, next) {
    try {
        const clerkUserId = auth_js_1.authAdapter.getUserId(req);
        if (!clerkUserId) {
            throw new AppError_js_1.AppError("Authentication required", 401, "UNAUTHORIZED");
        }
        const result = await organizationService.registerOrganization(clerkUserId, req.body);
        res.status(201).json({ success: true, data: result });
    }
    catch (err) {
        next(err);
    }
}
async function getMyOrganizationController(req, res, next) {
    try {
        if (!req.staff) {
            throw new AppError_js_1.AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
        }
        const organization = await organizationService.getMyOrganization(req.staff.organizationId);
        res.status(200).json({ success: true, data: organization });
    }
    catch (err) {
        next(err);
    }
}
async function updateMyOrganizationController(req, res, next) {
    try {
        if (!req.staff) {
            throw new AppError_js_1.AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
        }
        const organization = await organizationService.updateMyOrganization(req.staff.organizationId, req.body);
        res.status(200).json({ success: true, data: organization });
    }
    catch (err) {
        next(err);
    }
}
