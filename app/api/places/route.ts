import { NextRequest, NextResponse } from "next/server";
import { getStorage } from "@/lib/storage";
import { Place } from "@/lib/types";
import { isValidLatLng } from "@/lib/geo";
import { sortPlacesByName } from "@/lib/storage/searchHelper";
import { nanoid } from "nanoid";

export const dynamic = "force-dynamic";

// GET /api/places?q=검색어
export async function GET(req: NextRequest) {
  const storage = await getStorage();
  const q = req.nextUrl.searchParams.get("q") ?? undefined;
  const [places, meetings] = await Promise.all([
    q ? storage.searchPlaces({ q }) : sortPlacesByName(await storage.listPlaces()),
    storage.listMeetings(),
  ]);

  // 장소별 가장 최근 모임 일자 (사람 목록과 같은 방식으로 전체 모임을 한 번 훑어 집계)
  const lastMeetingByPlace = new Map<string, string>();
  for (const m of meetings) {
    for (const stop of m.stops) {
      if (!stop.placeId) continue;
      const prev = lastMeetingByPlace.get(stop.placeId);
      if (!prev || m.date > prev) lastMeetingByPlace.set(stop.placeId, m.date);
    }
  }

  const withStats = places.map((p) => ({ ...p, lastMeetingDate: lastMeetingByPlace.get(p.id) ?? null }));
  return NextResponse.json(withStats);
}

// POST /api/places - 새 장소 등록, 또는 body.id가 있으면 수정
export async function POST(req: NextRequest) {
  const storage = await getStorage();
  const body = await req.json();
  const now = new Date().toISOString();

  const existing = body.id ? await storage.getPlace(body.id) : null;

  // 위치(위도·경도): 새로 보내면 그 값, 안 보내면 기존 값 유지(주소 등을 고쳐도 위치가 지워지지 않게),
  // null로 보내면 지운다.
  const clearLocation = body.lat === null || body.lng === null;
  const sentLocation = body.lat !== undefined || body.lng !== undefined;
  if (!clearLocation && sentLocation && !isValidLatLng(body.lat, body.lng)) {
    return NextResponse.json({ error: "위치 값(위도·경도)이 올바르지 않습니다." }, { status: 400 });
  }
  const lat: number | undefined = clearLocation ? undefined : sentLocation ? body.lat : existing?.lat;
  const lng: number | undefined = clearLocation ? undefined : sentLocation ? body.lng : existing?.lng;

  const place: Place = {
    id: body.id ?? nanoid(),
    name: body.name,
    city: body.city,
    gu: body.gu,
    street: body.street,
    detail: body.detail,
    lat,
    lng,
    zonecode: body.zonecode,
    tel: body.tel,
    category: body.category,
    operatingStatus: body.operatingStatus ?? existing?.operatingStatus ?? "unconfirmed",
    lastCheckedAt: body.lastCheckedAt ?? existing?.lastCheckedAt,
    note: body.note ?? existing?.note,
    createdAt: existing?.createdAt ?? body.createdAt ?? now,
    updatedAt: now,
  };

  const saved = await storage.upsertPlace(place);
  return NextResponse.json(saved, { status: existing ? 200 : 201 });
}
