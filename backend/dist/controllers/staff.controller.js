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
exports.getMyStaffProfileController = getMyStaffProfileController;
exports.listStaffController = listStaffController;
exports.createStaffController = createStaffController;
exports.updateStaffController = updateStaffController;
const staffService = __importStar(require("../services/staff.service.js"));
const AppError_js_1 = require("../utils/AppError.js");
function getMyStaffProfileController(req, res, next) {
    try {
        if (!req.staff) {
            throw new AppError_js_1.AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
        }
        res.status(200).json({ success: true, data: req.staff });
    }
    catch (err) {
        next(err);
    }
}
async function listStaffController(req, res, next) {
    try {
        if (!req.staff) {
            throw new AppError_js_1.AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
        }
        const staff = await staffService.listStaff(req.staff.organizationId);
        res.status(200).json({ success: true, data: staff });
    }
    catch (err) {
        next(err);
    }
}
async function createStaffController(req, res, next) {
    try {
        if (!req.staff) {
            throw new AppError_js_1.AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
        }
        const staff = await staffService.createStaff(req.staff.organizationId, req.body);
        res.status(201).json({ success: true, data: staff });
    }
    catch (err) {
        next(err);
    }
}
async function updateStaffController(req, res, next) {
    try {
        if (!req.staff) {
            throw new AppError_js_1.AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
        }
        const staff = await staffService.updateStaff(req.params.id, req.staff.organizationId, req.body, req.staff.id);
        res.status(200).json({ success: true, data: staff });
    }
    catch (err) {
        next(err);
    }
}
