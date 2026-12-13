"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const queue_controller_js_1 = require("../controllers/queue.controller.js");
const validate_js_1 = require("../middleware/validate.js");
const queue_validator_js_1 = require("../validators/queue.validator.js");
const queueRouter = (0, express_1.Router)();
queueRouter.get("/:counterId", (0, validate_js_1.validateRequest)({ params: queue_validator_js_1.counterIdQueueParamSchema }), queue_controller_js_1.getCounterQueueController);
exports.default = queueRouter;
