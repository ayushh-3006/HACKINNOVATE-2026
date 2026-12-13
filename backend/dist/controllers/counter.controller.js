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
exports.listCountersController = listCountersController;
exports.getCounterByIdController = getCounterByIdController;
exports.createCounterController = createCounterController;
exports.updateCounterController = updateCounterController;
exports.updateCounterStatusController = updateCounterStatusController;
exports.assignCounterStaffController = assignCounterStaffController;
const counterService = __importStar(require("../services/counter.service.js"));
const AppError_js_1 = require("../utils/AppError.js");
async function listCountersController(_req, res, next) {
    try {
        const query = res.locals.validatedQuery ?? undefined;
        const counters = await counterService.listActiveCounters(query);
        res.status(200).json({ success: true, data: counters });
    }
    catch (err) {
        next(err);
    }
}
async function getCounterByIdController(req, res, next) {
    try {
        const query = res.locals.validatedQuery ?? undefined;
        const counter = await counterService.getCounterById(req.params.id, query);
        res.status(200).json({ success: true, data: counter });
    }
    catch (err) {
        next(err);
    }
}
async function createCounterController(req, res, next) {
    try {
        if (!req.staff) {
            throw new AppError_js_1.AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
        }
        const counter = await counterService.createCounter(req.staff.organizationId, req.body);
        res.status(201).json({ success: true, data: counter });
    }
    catch (err) {
        next(err);
    }
}
async function updateCounterController(req, res, next) {
    try {
        if (!req.staff) {
            throw new AppError_js_1.AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
        }
        const counter = await counterService.updateCounter(req.params.id, req.staff.organizationId, req.body);
        res.status(200).json({ success: true, data: counter });
    }
    catch (err) {
        next(err);
    }
}
async function updateCounterStatusController(req, res, next) {
    try {
        if (!req.staff) {
            throw new AppError_js_1.AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
        }
        const counter = await counterService.updateCounterStatus(req.params.id, req.staff.organizationId, req.body.isActive);
        res.status(200).json({ success: true, data: counter });
    }
    catch (err) {
        next(err);
    }
}
async function assignCounterStaffController(req, res, next) {
    try {
        if (!req.staff) {
            throw new AppError_js_1.AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
        }
        const counter = await counterService.assignCounterStaff(req.params.id, req.staff.organizationId, req.body.assignedStaffId);
        res.status(200).json({ success: true, data: counter });
    }
    catch (err) {
        next(err);
    }
}
