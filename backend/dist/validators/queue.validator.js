"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.counterIdQueueParamSchema = void 0;
const zod_1 = require("zod");
exports.counterIdQueueParamSchema = zod_1.z.object({
    counterId: zod_1.z.string().trim().uuid("Invalid counter ID"),
});
