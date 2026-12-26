import { useState } from "react";
import { UtensilsCrossed } from "lucide-react";
import { getCuisineMeta, getDishImage } from "../lib/foodMedia";

export function CuisineBanner({
  cuisine,
  dishName,
  className = "h-36",
  children,
}: {
  cuisine: string;
  dishName?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const meta = getCuisineMeta(cuisine);
  const src = dishName ? getDishImage(dishName, cuisine) : meta.img;

  return (
    <div className={`relative overflow-hidden bg-gradient-to-br ${meta.gradient} ${className}`}>
      {src && !failed && (
        <img
          src={src}
          alt={dishName ? `${dishName} — ${cuisine}` : cuisine}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover transition duration-500 group-hover:scale-105 ${
            loaded ? "opacity-95" : "opacity-0"
          }`}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/10" />
      {(failed || !src) && (
        <UtensilsCrossed
          size={40}
          className="absolute right-4 top-4 text-mango/35"
        />
      )}
      {children && (
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3.5 text-white">
          {children}
        </div>
      )}
    </div>
  );
}

export function FoodImage({
  dishName,
  cuisine,
  alt,
  className = "h-16 w-16 rounded-xl",
}: {
  dishName: string;
  cuisine?: string;
  alt?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const meta = getCuisineMeta(cuisine);
  const src = getDishImage(dishName, cuisine);

  return (
    <div
      className={`relative shrink-0 overflow-hidden bg-gradient-to-br ${meta.gradient} ${className}`}
    >
      {!failed ? (
        <img
          src={src}
          alt={alt ?? dishName}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover transition duration-300 ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center">
          <UtensilsCrossed size={20} className="text-mango/60" />
        </div>
      )}
    </div>
  );
}
