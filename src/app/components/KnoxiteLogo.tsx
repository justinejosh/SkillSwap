export function KnoxiteLogo({ className = "size-9", alt = "" }: { className?: string; alt?: string }) {
  return <img data-knoxite-logo src={`${import.meta.env.BASE_URL}knoxite.svg`} alt={alt}
    width={320} height={320} className={`shrink-0 object-contain ${className}`} />;
}
