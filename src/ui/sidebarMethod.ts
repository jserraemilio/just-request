export function sidebarMethod(method: string) {
  if (method === "OPTIONS") return "OPTN";
  if (method === "PATCH") return "PTCH";
  return method.slice(0, 4);
}
