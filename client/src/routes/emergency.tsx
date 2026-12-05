import { Outlet, createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/emergency")({ component: EmergencyLayout });
function EmergencyLayout() { return <Outlet />; }