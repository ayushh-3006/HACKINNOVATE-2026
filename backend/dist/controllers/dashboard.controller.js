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
exports.getDashboardOverviewController = getDashboardOverviewController;
exports.getDashboardCountersController = getDashboardCountersController;
exports.getRecentTokensController = getRecentTokensController;
const dashboardService = __importStar(require("../services/dashboard.service.js"));
async function getDashboardOverviewController(_req, res, next) {
    try {
        const query = res.locals.validatedQuery;
        const overview = await dashboardService.getDashboardOverview(query);
        res.status(200).json({ success: true, data: overview });
    }
    catch (err) {
        next(err);
    }
}
async function getDashboardCountersController(_req, res, next) {
    try {
        const query = res.locals.validatedQuery;
        const counters = await dashboardService.getDashboardCounters(query);
        res.status(200).json({ success: true, data: counters });
    }
    catch (err) {
        next(err);
    }
}
async function getRecentTokensController(_req, res, next) {
    try {
        const query = res.locals.validatedQuery;
        const recent = await dashboardService.getRecentTokens(query);
        res.status(200).json({ success: true, data: recent });
    }
    catch (err) {
        next(err);
    }
}
