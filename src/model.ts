export type Pair = {
  key: string;
  value: string;
  on: boolean;
  note: string;
  raw?: string;
};
export const pair = (key = "", value = "", note = ""): Pair => ({
  key,
  value,
  on: true,
  note,
});
export function parse(url: string, old: Pair[] = [], saved: Pair[] = []) {
  const query = url.split("#")[0].split("?").slice(1).join("?");
  const enabled = old.filter((x) => x.on);
  const original = saved.filter((x) => x.on);
  const rows: Pair[] = query
    ? query
        .split("&")
        .filter(Boolean)
        .map((raw, i) => {
          const [key, value] = new URLSearchParams("&" + raw).entries().next()
            .value ?? ["", ""];
          // Restoring a deleted query via URL undo also restores its descriptions.
          const note =
            enabled[i]?.key === key
              ? enabled[i].note
              : original[i]?.key === key
                ? original[i].note
                : enabled[i]?.note;
          return { ...pair(key, value, note), raw };
        })
    : [];
  old.forEach((p, i) => {
    if (!p.on) rows.splice(i, 0, p);
  });
  return rows;
}
export function sync(url: string, rows: Pair[]) {
  const [path, ...hash] = url.split("#");
  const query = rows
    .filter((p) => p.on && (p.key || p.value || p.raw !== undefined))
    .map(
      (p) =>
        p.raw ??
        new URLSearchParams([[p.key, p.value]])
          .toString()
          .replace(/%7B%7B([\w.-]+)%7D%7D/g, "{{$1}}"),
    )
    .join("&");
  return [path.split("?")[0] + (query ? "?" + query : ""), ...hash].join("#");
}
export const request = (
  folderId: string | null,
  name = "Untitled",
  method = "GET",
  path = "",
) => {
  const url = path ? "https://dummyjson.com/" + path : "";
  return {
    id: String(crypto.randomUUID()),
    folderId,
    name,
    method,
    url,
    params: parse(url),
    headers: [
      pair("Accept", "application/json"),
      pair("Content-Type", "application/json"),
    ],
    body: method === "POST" ? '{"firstName":"Alex"}' : "",
    token: "",
  };
};
export type Req = ReturnType<typeof request> & { position?: number };
export const sample = [
  request(
    "Users",
    "List users",
    "GET",
    "users?limit=10&skip=0&sortBy=firstName",
  ),
  request("Users", "Get user", "GET", "users/1"),
  request("Users", "Create user", "POST", "users/add"),
  request("Users", "Update user", "PUT", "users/1"),
  request("Users", "Delete user", "DELETE", "users/1"),
  request("Products", "List products", "GET", "products"),
  request("Products", "Get product", "GET", "products/1"),
  request("Products", "Add product", "POST", "products/add"),
  request("Categories", "List categories", "GET", "products/categories"),
  request("Carts", "List carts", "GET", "carts"),
  request("Posts", "List posts", "GET", "posts"),
  request("Authentication", "Sign in", "POST", "auth/login"),
];
sample[0].params.forEach(
  (p, i) => (p.note = ["Page size", "Offset", "Sort field"][i]),
);
export type Reply = {
  status: number;
  reason: string;
  ms: number;
  size: number;
  headers: string[][];
  body: string;
};
export const demo: Reply = {
  status: 200,
  reason: "OK",
  ms: 142,
  size: 2489,
  headers: [
    ["content-type", "application/json"],
    ["server", "Demo"],
  ],
  body: JSON.stringify({
    users: [
      "Emily",
      "Michael",
      "Sophia",
      "James",
      "Emma",
      "Oliver",
      "Ava",
      "Alex",
      "Mia",
      "Lucas",
    ].map((firstName, i) => ({
      id: i + 1,
      firstName,
      lastName: ["Johnson", "Williams", "Brown"][i % 3],
      age: 28 + i,
      email: firstName.toLowerCase() + "@example.com",
      role: i ? "user" : "admin",
      active: true,
    })),
    total: 208,
    skip: 0,
    limit: 10,
  }),
};
