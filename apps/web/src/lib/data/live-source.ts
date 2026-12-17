import "server-only";

import type { EndpointName } from "@touchstone/shared";
import { redirect } from "next/navigation";

import { ApiCallError, callApi, type ApiResponse } from "@/lib/api/call";
import { homeFor } from "@/lib/auth/role";
import { serverIdToken } from "@/lib/auth/server";

import type { DataSource } from "./source";

/**
 * Live mode: every screen's data comes from the HTTP API, called as the
 * signed-in person (their ID token from the Amplify cookies). Replies are
 * checked against the contract in callApi. Nothing is computed here.
 */

async function get<N extends EndpointName>(name: N, params?: Record<string, string>): Promise<ApiResponse<N>> {
  const token = await serverIdToken();
  if (!token) redirect("/sign-in");
  try {
    return await callApi(name, token, { params });
  } catch (e) {
    if (e instanceof ApiCallError) {
      if (e.code === "unauthorized") redirect("/sign-in");
      if (e.code === "role_not_chosen") redirect("/choose-role");
    }
    throw e;
  }
}

/** For "open one thing" screens: missing or not yours shows the page's not-found state. */
async function maybe<T>(load: Promise<T>): Promise<T | undefined> {
  try {
    return await load;
  } catch (e) {
    if (e instanceof ApiCallError && (e.code === "not_found" || e.code === "forbidden" || e.code === "results_not_released")) return undefined;
    throw e;
  }
}

export const liveSource: DataSource = {
  mode: "live",

  /** The signed-in person. A desk opened with the other role sends them to their own. */
  async me(role) {
    const user = await get("me");
    if (user.role !== role) redirect(homeFor(user.role));
    return user;
  },

  // The API already answers "mine" for the token's person, so the user argument isn't sent.
  listCourses: async () => (await get("listCourses")).items,
  getCourse: (courseId) => maybe(get("getCourse", { courseId })),
  listCourseExams: async (courseId) => (await get("listCourseExams", { courseId })).items,
  listExams: async () => (await get("listExams")).items,
  getExam: (examId) => maybe(get("getExam", { examId })),
  getRubric: (examId) => maybe(get("getRubric", { examId })),
  listCopies: async (examId) => (await get("listCopies", { examId })).items,
  myCopies: async () => (await get("myCopies")).items,
  getCopy: (copyId) => maybe(get("getCopy", { copyId })),
  getHeatmap: (examId) => maybe(get("getHeatmap", { examId })),
  getAgreement: (examId) => maybe(get("getAgreement", { examId })),
};
