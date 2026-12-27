import React from 'react';

interface HowToUseViewProps {
  onOpenStudio: () => void;
  onOpenSandbox3D: () => void;
}

export const HowToUseView: React.FC<HowToUseViewProps> = ({ onOpenStudio, onOpenSandbox3D }) => {
  return (
    <div className="max-w-[1040px] mx-auto px-4 lg:px-6 py-8 space-y-8">
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold text-[#171717] tracking-tight">
          How to Use ChromaRoom Studio
        </h1>
        <p className="text-base text-[#52524E] max-w-2xl leading-relaxed">
          A practical guide to selecting walls accurately, testing dark-to-light shades under CIE LAB lighting preservation, and exporting contractor-ready paint estimates.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[
          {
            step: '01. Upload or Choose a Test Room',
            body: 'Upload a well-lit JPG or PNG photo of your room (EXIF/GPS metadata is automatically stripped for privacy), or try one of the 4 reference rooms including the Charcoal Feature Bedroom dark-wall test.',
          },
          {
            step: '02. Select Wall Areas Precisely',
            body: 'Click directly on any wall using the Edge-Aware Magic Wand, trace sharp architectural corners with the Polygon tool, or refine edges around furniture and switches using the Brush and Eraser.',
          },
          {
            step: '03. Test Dual-Tone Shades, Finishes & Patterns',
            body: 'Add a second Accent Zone to pair two colors in one room. Switch between Matte, Eggshell, Satin, Semi-Gloss, and High-Gloss, or preview patterns like Venetian Limewash and Herringbone.',
          },
          {
            step: '04. Compare, Estimate ₹ Cost & Export PDF',
            body: 'Capture up to 4 designs into the Compare board, enter your wall width/height in feet to calculate litres and approximate INR cost, and download a Painter PDF specification sheet.',
          },
        ].map((card) => (
          <div key={card.step} className="bg-white border border-[#E5E5E0] rounded-xl p-5 space-y-2">
            <h2 className="text-base font-semibold text-[#171717]">{card.step}</h2>
            <p className="text-sm text-[#52524E] leading-relaxed">{card.body}</p>
          </div>
        ))}
      </div>

      <div className="bg-white border border-[#E5E5E0] rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-semibold text-[#171717]">
          Understanding Finish & Lighting in the 3D Sandbox
        </h2>
        <p className="text-sm text-[#52524E] leading-relaxed">
          Colors shift dramatically between morning sunlight and warm evening lamps. Open the 3D Lighting Sandbox to orbit an architectural room and switch between Natural Daylight (5500K), Warm Evening (2700K), and Cool Studio LED (4000K) while inspecting how Matte absorbs light versus how Satin and Semi-Gloss reflect highlights.
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          <button
            type="button"
            onClick={onOpenStudio}
            className="px-4 py-2 text-xs font-semibold bg-[#171717] text-white rounded-lg hover:bg-[#2E2E2E]"
          >
            Open 2D Paint Studio
          </button>
          <button
            type="button"
            onClick={onOpenSandbox3D}
            className="px-4 py-2 text-xs font-semibold border border-[#E5E5E0] rounded-lg text-[#171717] hover:bg-[#F6F6F4]"
          >
            Open 3D Lighting Sandbox
          </button>
        </div>
      </div>

      <div className="bg-[#F6F6F4] border border-[#E5E5E0] rounded-xl p-5 space-y-1.5 text-xs text-[#52524E]">
        <div className="font-semibold text-[#171717]">Visual Accuracy & Usage Notice</div>
        <p className="leading-relaxed">
          Uploaded room photos should be original images you own. Digital color previews use perceptual CIE LAB luminance preservation to simulate real shadows and plaster texture; however, final painted walls can vary slightly depending on display calibration, ambient light temperature, and wall primer coat. Always test a small physical sample swatch before purchasing bulk paint.
        </p>
      </div>
    </div>
  );
};
