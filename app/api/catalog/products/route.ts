import { NextResponse } from "next/server";
import { catalogRepository } from "@/src/modules/catalog/infrastructure/catalog-repository";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const page = Number(url.searchParams.get("page") ?? 1);
  const result = await catalogRepository.listPage({ category: url.searchParams.get("category")?.slice(0,80), query: url.searchParams.get("q")?.slice(0,100) }, Number.isSafeInteger(page)&&page>0?page:1);
  return NextResponse.json(result);
}
