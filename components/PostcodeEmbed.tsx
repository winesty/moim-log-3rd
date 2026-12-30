"use client";

import { useEffect, useRef } from "react";

/**
 * 휴대폰처럼 손가락으로 쓰거나 화면이 좁은 기기인지.
 * 이런 기기에서는 주소 검색을 팝업창(새 탭)으로 띄우지 않고 화면 안에 끼워 넣는다.
 * (다음 우편번호 공식 안내도 웹뷰·모바일에서는 팝업보다 끼워 넣기 방식을 권장한다)
 */
export function shouldEmbedPostcode(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768;
}

/**
 * 주소 검색 화면을 "페이지 흐름 안에" 끼워 넣는다. 화면 위에 떠 있는(position: fixed) 방식은
 * 아이폰에서 가상 키보드가 먹통이 되는 문제가 있어서, 일부러 일반 블록으로 만들었다.
 */
export default function PostcodeEmbed({ onComplete, onClose }: { onComplete: (data: any) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el || !window.daum?.Postcode) return;
    new window.daum.Postcode({
      oncomplete: onComplete,
      onresize: (size: { height: number }) => {
        el.style.height = `${size.height}px`;
      },
      width: "100%",
      height: "100%",
    }).embed(el);
    el.scrollIntoView({ block: "center" });
    // 한 번만 붙이면 되므로 의존성은 비워둔다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mt-2 border border-[#ddd8ca] rounded-lg bg-white overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b border-[#ddd8ca] bg-[#faf8f3]">
        <span className="text-sm font-medium">주소 검색</span>
        <button type="button" onClick={onClose} className="text-sm text-[#7a7768] bg-transparent p-0">
          ✕ 닫기
        </button>
      </div>
      <div ref={box} style={{ height: 420 }} />
    </div>
  );
}
