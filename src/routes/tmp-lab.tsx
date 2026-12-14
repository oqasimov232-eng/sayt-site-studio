import { createFileRoute } from "@tanstack/react-router";
import { ClientOnly } from "@tanstack/react-router";
import { LabyrinthView } from "@/components/labyrinth-view";
export const Route = createFileRoute("/tmp-lab")({ component: () => <div style={{ width: 360, margin: "0 auto" }}><ClientOnly><LabyrinthView layers={[]} run={{ key: "t", seed: 20261214, chests: [], mobs: [], bossDead: false, pos: null, dir: null }} events={{ chest: async () => "Sandıq açıldı! Siz qazandınız: 300 Qızıl", fight: async (i) => { (window as unknown as { fought: number }).fought = i; }, exit: async () => undefined }} /></ClientOnly></div> });
