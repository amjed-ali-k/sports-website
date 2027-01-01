import { hc } from "hono/client";
import type {
  AppType,
  EventType,
  Item,
  Participant,
  Registration,
  Result,
} from "@sports/api";
import type { Design } from "@/certificates";

export const TOKEN_KEY = "sports_admin_token";

/** Dispatched on `window` when the API rejects the stored token. */
export const UNAUTHORIZED_EVENT = "sports-admin:unauthorized";

const getAuthHeaders = (): Record<string, string> => {
  const token = localStorage.getItem(TOKEN_KEY);
  return token ? { Authorization: `Bearer ${token}` } : {};
};

/**
 * Rejects on any error status with the message the API sent, so that queries and
 * mutations see a failure instead of treating the error body as data.
 */
const apiFetch: typeof fetch = async (input, init) => {
  const response = await fetch(input, init);
  if (response.ok) return response;

  const isSignedIn = new Headers(init?.headers).has("Authorization");
  if (response.status === 401 && isSignedIn) {
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  }
  const body = await response.json().catch(() => null);
  throw Object.assign(
    new Error(
      body?.error || body?.message || `Request failed (${response.status})`
    ),
    { status: response.status }
  );
};

/** Client for the endpoints that work without signing in. */
export const bareApiClient = hc<AppType>(import.meta.env.VITE_API_URL, {
  fetch: apiFetch,
});

class ApiClient {
  private client = hc<AppType>(import.meta.env.VITE_API_URL, {
    headers: getAuthHeaders,
    fetch: apiFetch,
  });

  async getMe() {
    const response = await this.client.auth.me.$get();
    return response.json();
  }

  // Scores
  async getPrograms() {
    return (await this.client.api.scores.$get({})).json();
  }

  async getSheet(kind: "item" | "group-item", id: number) {
    const response = await this.client.api.scores[":kind"][":id"].$get({
      param: { kind, id: id.toString() },
    });
    return response.json();
  }

  async saveSheet(
    kind: "item" | "group-item",
    id: number,
    json: {
      revision: number;
      status?: "scheduled" | "on-going" | "finished";
      entries: {
        id: number;
        attendance: "registered" | "participated" | "not_participated" | null;
        place: "first" | "second" | "third" | null;
        mark: number | null;
      }[];
    }
  ) {
    const response = await this.client.api.scores[":kind"][":id"].$put({
      param: { kind, id: id.toString() },
      json,
    });
    const sheet = await response.json();
    // Errors have thrown already. This is for the types.
    if ("error" in sheet) throw new Error(sheet.error);
    return sheet;
  }

  // Activity
  async getActivity(query: { before?: string; adminId?: string; entity?: string }) {
    return (await this.client.api.activity.$get({ query })).json();
  }

  async getActivityAdmins() {
    return (await this.client.api.activity.admins.$get({})).json();
  }

  // Participants
  /** Everyone, with their chest numbers in the event. */
  async getParticipants(eventId?: number) {
    const response = await this.client.api.participants.$get({
      query: { eventId: eventId?.toString() },
    });
    return response.json();
  }

  async setChestNumber(eventId: number, participantId: number, chestNo: string) {
    const response = await this.client.api["chest-numbers"][":eventId"][
      ":participantId"
    ].$put({
      param: { eventId: eventId.toString(), participantId: participantId.toString() },
      json: { chestNo },
    });
    return response.json();
  }

  async copyChestNumbers(eventId: number, from: number, replace: boolean) {
    const response = await this.client.api["chest-numbers"][":eventId"].copy.$post({
      param: { eventId: eventId.toString() },
      json: { from, replace },
    });
    return response.json() as Promise<{
      same: number;
      different: { name: string; wanted: string; chestNo: string | null }[];
    }>;
  }

  async getParticipant(id: number) {
    const response = await this.client.api.participants[":id"].$get({
      param: { id: id.toString() },
    });
    return response.json();
  }

  async createParticipant(
    data: Omit<
      Participant,
      "id" | "organizationId" | "createdAt" | "updatedAt"
    > & {
      /** Gives them a number in this event: `chestNo`, or the next one. */
      eventId?: number;
    }
  ) {
    const response = await this.client.api.participants.$post({
      json: data,
    });
    return response.json();
  }

  async updateParticipant(
    id: number,
    data: Omit<
      Participant,
      "id" | "createdAt" | "organizationId" | "updatedAt" | "chestNo"
    >
  ) {
    const response = await this.client.api.participants[":id"].$put({
      param: { id: id.toString() },
      json: data,
    });
    return response.json();
  }

  async deleteParticipant(id: number) {
    const response = await this.client.api.participants[":id"].$delete({
      param: { id: id.toString() },
    });
    return response.json();
  }

  // Items
  async getItems() {
    const response = await this.client.api.items.$get({});
    return response.json();
  }

  async getItem(id: number) {
    const response = await this.client.api.items[":id"].$get({
      param: { id: id.toString() },
    });
    return response.json();
  }

  async createItem(
    data: Omit<Item, "id" | "createdAt" | "updatedAt"> & {
      maxParticipants: number;
    }
  ) {
    const response = await this.client.api.items.$post({
      json: data,
    });
    return response.json();
  }

  async updateItem(
    id: number,
    data: Omit<Item, "id" | "createdAt" | "updatedAt">
  ) {
    const response = await this.client.api.items[":id"].$put({
      param: { id: id.toString() },
      json: data,
    });
    return response.json();
  }

  async deleteItem(id: number) {
    const response = await this.client.api.items[":id"].$delete({
      param: { id: id.toString() },
    });
    return response.json();
  }

  // Categories
  async getEvents() {
    const response = await this.client.api.events.$get({});
    return response.json();
  }

  async getEvent(id: number) {
    const response = await this.client.api.events[":id"].$get({
      param: { id: id.toString() },
    });
    return response.json();
  }

  async updateEvent(
    id: number,
    data: Omit<EventType, "id" | "createdAt" | "updatedAt" | "organizationId">
  ) {
    const response = await this.client.api.events[":id"].$put({
      param: { id: id.toString() },
      json: data,
    });
    return response.json();
  }

  async createEvent(
    data: Omit<EventType, "id" | "createdAt" | "updatedAt" | "organizationId">
  ) {
    const response = await this.client.api.events.$post({
      json: data,
    });
    return response.json();
  }

  // Registrations
  async getRegistrations() {
    const response = await this.client.api.registrations.$get({});
    return response.json();
  }

  // Registrations
  async getRegistrationsForItem(itemId: string) {
    const response = await this.client.api.registrations.item[":itemId"].$get({
      param: {
        itemId,

      },
    });
    return response.json();
  }

  async getRegistration(id: number) {
    const response = await this.client.api.registrations[":id"].$get({
      param: { id: id.toString() },
    });
    return response.json();
  }

  async createRegistration(
    data: Omit<Registration, "id" | "createdAt" | "updatedAt">
  ) {
    const response = await this.client.api.registrations.$post({
      json: data,
    });
    return response.json();
  }

  async updateRegistration(
    id: number,
    data: {
      status: "registered" | "participated" | "not_participated";
    }
  ) {
    const response = await this.client.api.registrations[":id"].$put({
      param: { id: id.toString() },
      json: data,
    });
    return response.json();
  }

  async updateRegisrationStatus(
    id: number,
    status: "registered" | "participated" | "not_participated"
  ) {
    const response = await this.client.api.registrations[":id"].status.$patch({
      param: { id: id.toString() },
      json: { status },
    });
    return response.json();
  }

  async deleteRegistration(id: number) {
    const response = await this.client.api.registrations[":id"].$delete({
      param: { id: id.toString() },
    });
    return response.json();
  }

  async getCertificates(
    itemId: string,
    type: string
  ): Promise<Certificate[] | { error: string }> {
    const response = await this.client.api.certificates.all[":itemId"][
      ":type"
    ].$get({
      param: {
        itemId,
        type,
      },
    });
    return response.json();
  }

  async getGroupCertificates(
    itemId: string,
    type: string
  ): Promise<Certificate[] | { error: string }> {
    const response = await this.client.api.certificates.allgroup[":itemId"][
      ":type"
    ].$get({
      param: {
        itemId,
        type,
      },
    });
    return response.json();
  }

  /** Everyone the event has a certificate for. */
  async getPrintable(eventId: number) {
    const response = await this.client.api.certificates.printable[":eventId"].$get({
      param: { eventId: eventId.toString() },
    });
    return response.json();
  }

  /** The designs of up to 40 certificates. Makes those that don't exist yet. */
  async prepareCertificates(eventId: number, certificates: Achievement[]) {
    const response = await this.client.api.certificates.prepare.$post({
      json: {
        eventId,
        certificates: certificates.map(({ itemType, itemId, type, id }) => ({
          itemType,
          itemId,
          type,
          id,
        })),
      },
    });
    return (await response.json()) as { key: string; data: Design }[];
  }

  async generateCertificate(data: {
    id: number;
    type: "participation" | "first" | "second" | "third";
    itemId: number;
    participantId: number;
    itemType: "item" | "group-item";
  }) {
    const response = await this.client.api.certificates.new.$post({
      json: data,
    });
    return response.json() as unknown as
      | Certificate
      | {
          error: string;
        };
  }

  // Results
  async getResults() {
    const response = await this.client.api.results.$get({});
    return response.json();
  }

  async getResult(itemId: number) {
    const response = await this.client.api.results.item[":itemId"].$get({
      param: { itemId: itemId.toString() },
    });
    return response.json();
  }

  async createResult(
    data: Omit<Result, "id" | "createdAt" | "updatedAt" | "points">
  ) {
    const response = await this.client.api.results.$post({
      json: data,
    });
    return response.json();
  }

  async updateResult(
    id: number,
    data: Omit<Result, "id" | "createdAt" | "updatedAt">
  ) {
    const response = await this.client.api.results[":id"].$put({
      param: { id: id.toString() },
      json: data,
    });
    return response.json();
  }

  async deleteResult(id: number) {
    const response = await this.client.api.results[":id"].$delete({
      param: { id: id.toString() },
    });
    return response.json();
  }

  // Leaderboard
  async getLeaderboard() {
    const response = await this.client.api.results.leaderboard.$get({});
    return response.json();
  }

  async getStats() {
    const response = await this.client.api.stats.stats.$get({});
    return response.json();
  }

  async getEventResultStats(eventId: number) {
    const response = await this.client.api.stats.event[":eventId"].results.$get(
      {
        param: { eventId: eventId.toString() },
      }
    );
    return response.json();
  }

  // Group Items
  async getGroupItems() {
    const response = await this.client.api.groups.items.$get({});
    return response.json();
  }

  async createGroupItem(data: {
    name: string;
    pointsFirst: number;
    pointsSecond: number;
    pointsThird: number;
    minParticipants: number;
    maxParticipants: number;
    eventId: number;
    gender: "male" | "female" | "any";
  }) {
    const response = await this.client.api.groups.items.$post({
      json: data,
    });
    return response.json();
  }

  async updateGroupItem(
    id: number,
    data: {
      name?: string;
      pointsFirst?: number;
      pointsSecond?: number;
      pointsThird?: number;
      minParticipants?: number;
      maxParticipants?: number;
      eventId?: number;
      gender?: "male" | "female" | "any";
    }
  ) {
    const response = await this.client.api.groups.items[":id"].$put({
      param: { id: id.toString() },
      json: data,
    });
    return response.json();
  }

  async deleteGroupItem(id: number) {
    const response = await this.client.api.groups.items[":id"].$delete({
      param: { id: id.toString() },
    });
    return response.json();
  }

  // Group Registrations
  async getGroupRegistrations() {
    const response = await this.client.api.groups.registrations.$get({});
    return response.json();
  }

  async getGroupRegistration(id: number) {
    const response = await this.client.api.groups.registrations[":id"].$get({
      param: { id: id.toString() },
    });
    return response.json();
  }

  async createGroupRegistration(data: {
    groupItemId: number;
    participantIds: number[];
    sectionId?: number;
    name?: string;
  }) {
    const response = await this.client.api.groups.registrations.$post({
      json: data,
    });
    return response.json();
  }

  async updateGroupRegistration(
    id: number,
    data: {
      groupItemId?: number;
      participantIds?: number[];
      name?: string;
    }
  ) {
    const response = await this.client.api.groups.registrations[":id"].$put({
      param: { id: id.toString() },
      json: data,
    });
    return response.json();
  }

  async getGroupResults() {
    const response = await this.client.api.groups.results.$get({});
    return response.json();
  }

  async createGroupResult(data: {
    groupRegistrationId: number;
    position: "first" | "second" | "third";
    mark?: number | null;
  }) {
    const response = await this.client.api.groups.results.$post({
      json: data,
    });
    return response.json();
  }

  async deleteGroupResult(id: number) {
    const response = await this.client.api.groups.results[":id"].$delete({
      param: { id: id.toString() },
    });
    return response.json();
  }

  async deleteGroupRegistration(id: number) {
    const response = await this.client.api.groups.registrations[":id"].$delete({
      param: { id: id.toString() },
    });
    return response.json();
  }

  async getSettings() {
    const response = await this.client.api.settings.$get();
    return response.json();
  }

  // Sections
  async getSections() {
    const response = await this.client.api.sections.$get({});
    return response.json();
  }

  async getSection(id: number) {
    const response = await this.client.api.sections[":id"].$get({
      param: { id: id.toString() },
    });
    return response.json();
  }

  async addSection(data: { name: string; slug: string }) {
    const response = await this.client.api.sections.$post({
      json: data,
    });
    return response.json();
  }

  async editSection(
    id: number,
    data: { name: string; slug?: string | null | undefined }
  ) {
    const response = await this.client.api.sections[":id"].$put({
      param: { id: id.toString() },
      json: data,
    });
    return response.json();
  }

  async deleteSection(id: number) {
    const response = await this.client.api.sections[":id"].$delete({
      param: { id: id.toString() },
    });
    return response.json();
  }

  async updateSettings(data: {
    eventName: string;
    eventDate: string;
    registrationEndDate: string;
    maxRegistrationsPerParticipant: string;
    isRegistrationOpen: string;
    isResultsPublished: string;
  }) {
    const response = await this.client.api.settings.$put({
      json: data,
    });
    return response.json();
  }

  async getAdmins() {
    const response = await this.client.api.admins.$get({});
    return response.json();
  }

  async updateAdmin(
    id: number,
    data: {
      role?: "rep" | "manager" | "controller" | "super_admin";
      name?: string;
      email?: string;
      /** Null for all events. */
      eventIds?: number[] | null;
      isDisabled?: boolean;
    }
  ) {
    const response = await this.client.api.admins[":id"].$put({
      param: { id: id.toString() },
      json: data,
    });
    return response.json();
  }

  async createAdmin(data: {
    email: string;
    name: string;
    role: "rep" | "manager" | "controller" | "super_admin";
    password: string;
    eventIds: number[] | null;
  }) {
    const response = await this.client.api.admins.$post({
      json: data,
    });
    return response.json();
  }

  async deleteAdmin(id: number) {
    const response = await this.client.api.admins[":id"].$delete({
      param: { id: id.toString() },
    });
    return response.json();
  }

  async updateProfile(data: { fullName: string; email: string }) {
    const response = await this.client.api.profile.profile.$put({
      json: data,
    });
    return response.json();
  }

  async updatePassword(data: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) {
    const response = await this.client.api.profile.password.$put({
      json: {
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
      },
    });
    return response.json();
  }

  async getOrganization() {
    const response = await this.client.api.profile.organization.$get({});
    return response.json();
  }

  async updateOrganization(data: { name: string; description?: string }) {
    const response = await this.client.api.profile.organization.$put({
      json: data,
    });
    return response.json();
  }

  async uploadFile(data: FormData): Promise<{ url: string }> {
    const response = await apiFetch(this.client.api.file["upload-image"].$url(), {
      method: "POST",
      body: data,
      headers: getAuthHeaders(),
    });
    return response.json();
  }
}

export const apiClient = new ApiClient();

type Achievement = {
  itemType: "item" | "group-item";
  itemId: number;
  type: "participation" | "first" | "second" | "third";
  id: number;
};

export type Certificate = {
  type: "custom" | "participation" | "first" | "second" | "third" | null;
  id: number;
  data: unknown;
  ref: number | null;
  createdAt: string;
  updatedAt: string;
  itemId: number | null;
  key: string;
};
