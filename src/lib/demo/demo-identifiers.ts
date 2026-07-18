export const DEMO_USER_IDS = {
  platformAdmin: "user_platform_admin",
  scheduler: "user_acme_scheduler",
  resourceManager: "user_acme_resource_manager",
  viewer: "user_northwind_viewer",
} as const;

export const DEMO_ORG_IDS = {
  acmeHealth: "org_acme_health",
  northwindLabs: "org_northwind_labs",
} as const;

export const DEMO_RESOURCE_IDS = {
  drLane: "resource_dr_lane",
  roomAtlas: "resource_room_atlas",
  labNorth: "resource_lab_north",
} as const;

export const DEMO_CUSTOMER_IDS = {
  elena: "customer_elena_pierce",
  miles: "customer_miles_turner",
  nina: "customer_nina_shah",
} as const;

export const DEMO_SESSION_OPTIONS = [
  {
    userId: DEMO_USER_IDS.platformAdmin,
    organizationSlug: "acme-health",
    label: "Platform admin in Acme Health",
  },
  {
    userId: DEMO_USER_IDS.scheduler,
    organizationSlug: "acme-health",
    label: "Acme scheduler",
  },
  {
    userId: DEMO_USER_IDS.resourceManager,
    organizationSlug: "acme-health",
    label: "Acme resource manager",
  },
  {
    userId: DEMO_USER_IDS.viewer,
    organizationSlug: "northwind-labs",
    label: "Northwind viewer",
  },
] as const;
