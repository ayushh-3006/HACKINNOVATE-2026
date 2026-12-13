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
exports.createTokenController = createTokenController;
exports.getTokenByIdController = getTokenByIdController;
exports.completeTokenController = completeTokenController;
exports.skipTokenController = skipTokenController;
exports.cancelTokenController = cancelTokenController;
exports.getTokenHistoryController = getTokenHistoryController;
const queueService = __importStar(require("../services/queue.service.js"));
const tokenService = __importStar(require("../services/token.service.js"));
const AppError_js_1 = require("../utils/AppError.js");
async function createTokenController(req, res, next) {
    try {
        const token = await tokenService.bookToken(req.body);
        res.status(201).json({ success: true, data: token });
    }
    catch (err) {
        next(err);
    }
}
async function getTokenByIdController(req, res, next) {
    try {
        const query = res.locals.validatedQuery ?? undefined;
        const token = await tokenService.getPublicTokenById(req.params.id, query);
        res.status(200).json({ success: true, data: token });
    }
    catch (err) {
        next(err);
    }
}
async function completeTokenController(req, res, next) {
    try {
        if (!req.staff) {
            throw new AppError_js_1.AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
        }
        const token = await queueService.completeToken(req.params.id, req.staff);
        res.status(200).json({ success: true, data: token });
    }
    catch (err) {
        next(err);
    }
}
async function skipTokenController(req, res, next) {
    try {
        if (!req.staff) {
            throw new AppError_js_1.AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
        }
        const token = await queueService.skipToken(req.params.id, req.staff);
        res.status(200).json({ success: true, data: token });
    }
    catch (err) {
        next(err);
    }
}
async function cancelTokenController(req, res, next) {
    try {
        const token = await queueService.cancelToken(req.params.id, {
            actor: req.staff,
            customerPhone: req.body?.customerPhone,
        });
        res.status(200).json({ success: true, data: token });
    }
    catch (err) {
        next(err);
    }
}
async function getTokenHistoryController(req, res, next) {
    try {
        if (!req.staff) {
            throw new AppError_js_1.AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
        }
        const history = await tokenService.getTokenHistory(req.params.id, req.staff.organizationId);
        res.status(200).json({ success: true, data: history });
    }
    catch (err) {
        next(err);
    }
}
