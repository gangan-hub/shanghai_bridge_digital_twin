import { defineStore } from "pinia";
import client from "../api/client";

/* 用户信息与 token 一起持久化，避免刷新页面后顶栏用户名丢失 */
function readCachedUser() {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch (_e) {
    return null;
  }
}

export const useAuthStore = defineStore("auth", {
  state: () => ({
    token: localStorage.getItem("token") || "",
    user: readCachedUser(),
  }),
  actions: {
    async login(username, password) {
      const { data } = await client.post("/auth/login", { username, password });
      this.token = data.token;
      this.user = data.user || { username };
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(this.user));
    },
    logout() {
      this.token = "";
      this.user = null;
      localStorage.removeItem("token");
      localStorage.removeItem("user");
    },
  },
});
