import { NextRequest, NextResponse } from "next/server";
import { getStorage } from "@/lib/storage";
import { latestMenuSnapshot, pastMenuSnapshots } from "@/lib/storage/searchHelper";
import { isValidLatLng } from "@/lib/geo";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const storage = await getStorage();
  const place = await storage.getPlace(params.id);
  if (!place) return NextResponse.json({ error: "not found" }, { status: 404 });

  const [menus, meetings] = await Promise.all([
    storage.listMenuSnapshots(params.id),
    storage.listMeetingsByPlace(params.id),
  ]);

  return NextResponse.json({
    place,
    currentMenu: latestMenuSnapshot(menus, params.id),
    pastMenus: pastMenuSnapshots(menus, params.id),
    meetings,
  });
}

// PATCH /api/places/[id]  body: { lat, lng } → 위치 저장 / { clear: true } → 위치 지우기
// 다른 항목(주소·전화·메모 등)은 건드리지 않는다.
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const body = await req.json().catch(() => ({}));
  const storage = await getStorage();
  const place = await storage.getPlace(params.id);
  if (!place) return NextResponse.json({ error: "not found" }, { status: 404 });

  const next = { ...place, updatedAt: new Date().toISOString() };
  if (body.clear) {
    delete next.lat;
    delete next.lng;
  } else {
    if (!isValidLatLng(body.lat, body.lng)) {
      return NextResponse.json({ error: "위치 값(위도·경도)이 올바르지 않습니다." }, { status: 400 });
    }
    next.lat = body.lat;
    next.lng = body.lng;
  }
  const saved = await storage.upsertPlace(next);
  return NextResponse.json(saved);
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const storage = await getStorage();
  await storage.deletePlace(params.id);
  return NextResponse.json({ ok: true });
}
