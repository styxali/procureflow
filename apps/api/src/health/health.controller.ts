import { Controller, Get } from "@nestjs/common";

export interface HealthLiveResponse {
  readonly status: "ok";
  readonly service: "procureflow-api";
}

@Controller("health")
export class HealthController {
  @Get("live")
  getLive(): HealthLiveResponse {
    return {
      status: "ok",
      service: "procureflow-api",
    };
  }
}
