import { PrismaClient, PlatformRole, MembershipRole, BookingStatus, WaitlistStatus } from "@prisma/client";
import { DateTime } from "luxon";
import { DEMO_CUSTOMER_IDS, DEMO_ORG_IDS, DEMO_RESOURCE_IDS, DEMO_USER_IDS } from "../src/lib/demo/demo-identifiers";

const prisma = new PrismaClient();

async function main() {
  await prisma.auditLog.deleteMany();
  await prisma.waitlistEntry.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.availabilityException.deleteMany();
  await prisma.availabilityRule.deleteMany();
  await prisma.resource.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.membership.deleteMany();
  await prisma.organization.deleteMany();
  await prisma.user.deleteMany();

  await prisma.user.createMany({
    data: [
      {
        id: DEMO_USER_IDS.platformAdmin,
        email: "platform.admin@ww9.dev",
        fullName: "Nadia Platform",
        platformRole: PlatformRole.PLATFORM_ADMIN,
      },
      {
        id: DEMO_USER_IDS.scheduler,
        email: "scheduler@acmehealth.dev",
        fullName: "Ari Scheduler",
        platformRole: PlatformRole.MEMBER,
      },
      {
        id: DEMO_USER_IDS.resourceManager,
        email: "resources@acmehealth.dev",
        fullName: "Maya Resource Manager",
        platformRole: PlatformRole.MEMBER,
      },
      {
        id: DEMO_USER_IDS.viewer,
        email: "viewer@northwindlabs.dev",
        fullName: "Victor Viewer",
        platformRole: PlatformRole.MEMBER,
      },
    ],
  });

  await prisma.organization.createMany({
    data: [
      {
        id: DEMO_ORG_IDS.acmeHealth,
        name: "Acme Health",
        slug: "acme-health",
        timezone: "America/Los_Angeles",
      },
      {
        id: DEMO_ORG_IDS.northwindLabs,
        name: "Northwind Labs",
        slug: "northwind-labs",
        timezone: "America/New_York",
      },
    ],
  });

  const memberships = {
    acmeScheduler: "membership_acme_scheduler",
    acmeResourceManager: "membership_acme_resource_manager",
    northwindViewer: "membership_northwind_viewer",
  };

  await prisma.membership.createMany({
    data: [
      {
        id: memberships.acmeScheduler,
        organizationId: DEMO_ORG_IDS.acmeHealth,
        userId: DEMO_USER_IDS.scheduler,
        role: MembershipRole.SCHEDULER,
      },
      {
        id: memberships.acmeResourceManager,
        organizationId: DEMO_ORG_IDS.acmeHealth,
        userId: DEMO_USER_IDS.resourceManager,
        role: MembershipRole.RESOURCE_MANAGER,
      },
      {
        id: memberships.northwindViewer,
        organizationId: DEMO_ORG_IDS.northwindLabs,
        userId: DEMO_USER_IDS.viewer,
        role: MembershipRole.VIEWER,
      },
    ],
  });

  await prisma.resource.createMany({
    data: [
      {
        id: DEMO_RESOURCE_IDS.drLane,
        organizationId: DEMO_ORG_IDS.acmeHealth,
        name: "Dr. Lane Consultation",
        slug: "dr-lane-consultation",
        timezone: "America/Los_Angeles",
        slotIntervalMinutes: 30,
        bookingLeadMinutes: 60,
      },
      {
        id: DEMO_RESOURCE_IDS.roomAtlas,
        organizationId: DEMO_ORG_IDS.acmeHealth,
        name: "Room Atlas",
        slug: "room-atlas",
        timezone: "America/Los_Angeles",
        slotIntervalMinutes: 30,
        bookingLeadMinutes: 30,
      },
      {
        id: DEMO_RESOURCE_IDS.labNorth,
        organizationId: DEMO_ORG_IDS.northwindLabs,
        name: "Lab North",
        slug: "lab-north",
        timezone: "America/New_York",
        slotIntervalMinutes: 60,
        bookingLeadMinutes: 120,
      },
    ],
  });

  await prisma.availabilityRule.createMany({
    data: [
      ...[1, 2, 3, 4, 5].map((day) => ({
        organizationId: DEMO_ORG_IDS.acmeHealth,
        resourceId: DEMO_RESOURCE_IDS.drLane,
        dayOfWeek: day,
        startTimeLocal: "09:00",
        endTimeLocal: "17:00",
      })),
      ...[1, 2, 3, 4, 5].map((day) => ({
        organizationId: DEMO_ORG_IDS.acmeHealth,
        resourceId: DEMO_RESOURCE_IDS.roomAtlas,
        dayOfWeek: day,
        startTimeLocal: "08:00",
        endTimeLocal: "18:00",
      })),
      ...[1, 2, 3, 4, 5].map((day) => ({
        organizationId: DEMO_ORG_IDS.northwindLabs,
        resourceId: DEMO_RESOURCE_IDS.labNorth,
        dayOfWeek: day,
        startTimeLocal: "10:00",
        endTimeLocal: "16:00",
      })),
    ],
  });

  await prisma.customer.createMany({
    data: [
      {
        id: DEMO_CUSTOMER_IDS.elena,
        organizationId: DEMO_ORG_IDS.acmeHealth,
        fullName: "Elena Pierce",
        email: "elena.pierce@example.com",
        phone: "555-0001",
        timezone: "America/Los_Angeles",
      },
      {
        id: DEMO_CUSTOMER_IDS.miles,
        organizationId: DEMO_ORG_IDS.acmeHealth,
        fullName: "Miles Turner",
        email: "miles.turner@example.com",
        phone: "555-0002",
        timezone: "America/Los_Angeles",
      },
      {
        id: DEMO_CUSTOMER_IDS.nina,
        organizationId: DEMO_ORG_IDS.northwindLabs,
        fullName: "Nina Shah",
        email: "nina.shah@example.com",
        phone: "555-1000",
        timezone: "America/New_York",
      },
    ],
  });

  const tomorrow = DateTime.now().plus({ days: 1 }).startOf("day");
  const bookingStart = tomorrow.set({ hour: 10, minute: 0 }).toUTC();
  const bookingEnd = tomorrow.set({ hour: 11, minute: 0 }).toUTC();

  await prisma.booking.createMany({
    data: [
      {
        organizationId: DEMO_ORG_IDS.acmeHealth,
        resourceId: DEMO_RESOURCE_IDS.drLane,
        customerId: DEMO_CUSTOMER_IDS.elena,
        createdByMembershipId: memberships.acmeScheduler,
        status: BookingStatus.CONFIRMED,
        startsAtUtc: bookingStart.toJSDate(),
        endsAtUtc: bookingEnd.toJSDate(),
        timezone: "America/Los_Angeles",
        localStart: tomorrow.set({ hour: 10, minute: 0 }).toISO(),
        localEnd: tomorrow.set({ hour: 11, minute: 0 }).toISO(),
        notes: "Initial consult",
      },
    ],
  });

  await prisma.waitlistEntry.createMany({
    data: [
      {
        organizationId: DEMO_ORG_IDS.acmeHealth,
        resourceId: DEMO_RESOURCE_IDS.drLane,
        customerId: DEMO_CUSTOMER_IDS.miles,
        createdByMembershipId: memberships.acmeScheduler,
        status: WaitlistStatus.ACTIVE,
        desiredDate: tomorrow.toISODate() ?? "",
        desiredStartTimeLocal: "10:00",
        desiredEndTimeLocal: "12:00",
        timezone: "America/Los_Angeles",
        durationMinutes: 60,
        notes: "Prefers late morning if a slot opens.",
      },
    ],
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
