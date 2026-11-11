import { queryOptions } from "@tanstack/react-query";
import { readZombie, readZombieChat } from "./zombie.functions";
export const zombieQuery = (id: string) => queryOptions({ queryKey: ["zombie", id], queryFn: () => readZombie(), refetchInterval: 5000 });
export const zombieChatQuery = (room: string) => queryOptions({ queryKey: ["zombie-chat", room], queryFn: () => readZombieChat({ data: { room } }), refetchInterval: 5000 });