import React, { useState } from 'react';
import { Scale } from 'lucide-react';

interface DojSealProps {
  size?: number;
  className?: string;
}

export const DojSeal: React.FC<DojSealProps> = ({ size = 56, className = '' }) => {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-full bg-[#132B5B] border-2 border-[#C59B27] flex items-center justify-center text-[#FACC15] shrink-0 ${className}`}
        aria-label="Department of Justice Seal"
      >
        <Scale style={{ width: size * 0.5, height: size * 0.5 }} />
      </div>
    );
  }

  return (
    <img
      src="/assets/aistudio/image_ae6f4459.png"
      alt="Department of Justice Seal"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`object-contain rounded-full shrink-0 ${className}`}
    />
  );
};
