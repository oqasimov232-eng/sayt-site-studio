import { queryOptions } from "@tanstack/react-query";
import { communityData } from "./community.functions";
export const communityQuery = (id: string) => queryOptions({ queryKey: ["community", id], queryFn: () => communityData(), staleTime: 15_000 });
export const forumCategories = ["Suallar ve oyunda kömek", "Oyunda yenilikler", "Ideyalar ve Teklifler", "Sehvler Şikayetler", "Algi Satgi", "Diger"];