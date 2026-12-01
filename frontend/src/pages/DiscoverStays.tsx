
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE_URL } from "../config/api";
import { getImageUrl } from "../utils/imageUrl";
import { getFallbackStayImage } from "../utils/imageFallback";
import NotificationBell from "../components/NotificationBell";

interface Stay {
  id: string;
  accommodation: string;
  location: string;
  starRating: number;
  nightlyRate: string | number;
  status: string;
  description?: string;
  images: string[];
}

interface AccommodationResponse {
  id: string | number;
  name?: string;
  accommodation?: string;
  address?: string;
  location?: string;
  star_rating?: number | string;
  starRating?: number | string;
  price_per_night?: number | string;
  pricePerNight?: number | string;
  nightly_rate?: number | string;
  nightlyRate?: number | string;
  status?: string;
  description?: string;
  images?: unknown;
  image?: unknown;
  image_url?: unknown;
  imageUrl?: unknown;
  image_urls?: unknown;
  photos?: unknown;
  cover_image?: unknown;
  thumbnail?: unknown;
}

interface FavoriteResponseItem {
  id?: string | number;
  accommodation_id?: string | number;
}

interface FavoritesApiResponse {
  favorites?: FavoriteResponseItem[];
  message?: string;
}

const getToken = (): string | null =>
  localStorage.getItem("lavilla_token") ||
  localStorage.getItem("token");

const extractImagePaths = (value: unknown): string[] => {
  if (value === null || value === undefined) return [];

  if (Array.isArray(value)) {
    return value.flatMap((item) => extractImagePaths(item));
  }

  if (typeof value === "object") {
    const imageObject = value as Record<string, unknown>;
    const possibleKeys = [
      "url",
      "path",
      "src",
      "image_url",
      "imageUrl",
      "image",
      "filename",
      "file",
    ];

    for (const key of possibleKeys) {
      if (imageObject[key]) {
        const result = extractImagePaths(imageObject[key]);
        if (result.length > 0) return result;
      }
    }

    return [];
  }

  if (typeof value !== "string") return [];

  const cleaned = value.trim();

  if (
    !cleaned ||
    cleaned === "null" ||
    cleaned === "undefined" ||
    cleaned === "[object Object]"
  ) {
    return [];
  }

  if (
    (cleaned.startsWith("[") && cleaned.endsWith("]")) ||
    (cleaned.startsWith("{") && cleaned.endsWith("}"))
  ) {
    try {
      return extractImagePaths(JSON.parse(cleaned));
    } catch {
      // Treat invalid JSON as a normal image path.
    }
  }

  return [cleaned];
};

const getAccommodationImages = (item: AccommodationResponse): string[] => {
  const possibleImageFields = [
    item.images,
    item.cover_image,
    item.image_url,
    item.imageUrl,
    item.image_urls,
    item.photos,
    item.image,
    item.thumbnail,
  ];

  const paths = possibleImageFields.flatMap((field) =>
    extractImagePaths(field)
  );

  return Array.from(new Set(paths));
};

const money = (value: string | number): string => {
  const amount = Number(value);

  if (!Number.isFinite(amount)) return "Price on request";

  return new Intl.NumberFormat("en-ZA", {
    style: "currency",
    currency: "ZAR",
    maximumFractionDigits: 0,
  }).format(amount);
};

async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();

  const copied = document.execCommand("copy");
  document.body.removeChild(textarea);

  if (!copied) {
    throw new Error("Unable to copy the link. Please copy it manually.");
  }
}

export function DiscoverStays() {
  const navigate = useNavigate();

  const [stays, setStays] = useState<Stay[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [shareMessage, setShareMessage] = useState("");
  const [sharingId, setSharingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const fetchStays = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(
          `${API_BASE_URL}/accommodations?status=Published`,
          {
            headers: { Accept: "application/json" },
          }
        );

        if (!response.ok) {
          throw new Error(
            `Unable to load accommodations (${response.status}).`
          );
        }

        const data: unknown = await response.json();
        let records: unknown = data;

        if (!Array.isArray(records) && records && typeof records === "object") {
          const result = records as Record<string, unknown>;
          const nested = result.data;

          if (Array.isArray(result.accommodations)) {
            records = result.accommodations;
          } else if (Array.isArray(nested)) {
            records = nested;
          } else if (nested && typeof nested === "object") {
            const nestedData = nested as Record<string, unknown>;
            records = nestedData.accommodations ?? nestedData.results;
          } else {
            records = result.results;
          }
        }

        if (!Array.isArray(records)) {
          throw new Error(
            "The server returned an unsupported accommodations format."
          );
        }

        const normalized: Stay[] = (records as AccommodationResponse[])
          .filter(
            (item) =>
              item &&
              item.id !== undefined &&
              item.id !== null &&
              (!item.status || item.status.toLowerCase() === "published")
          )
          .map((item) => ({
            id: String(item.id),
            accommodation:
              item.name ?? item.accommodation ?? "Untitled property",
            location:
              item.address ?? item.location ?? "Location not provided",
            starRating: Number(item.star_rating ?? item.starRating ?? 0),
            nightlyRate:
              item.price_per_night ??
              item.pricePerNight ??
              item.nightly_rate ??
              item.nightlyRate ??
              "",
            status: item.status ?? "Published",
            description: item.description ?? "",
            images: getAccommodationImages(item),
          }));

        const uniqueStays = Array.from(
          new Map(normalized.map((stay) => [stay.id, stay])).values()
        );

        if (active) setStays(uniqueStays);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load accommodations."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void fetchStays();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    const loadFavoriteIds = async () => {
      const token = getToken();

      if (!token) {
        if (active) setFavoriteIds([]);
        return;
      }

      try {
        const response = await fetch(`${API_BASE_URL}/favorites`, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        });

        if (response.status === 401) {
          if (active) setFavoriteIds([]);
          return;
        }

        if (!response.ok) {
          throw new Error("Unable to load saved accommodations.");
        }

        const data: FavoritesApiResponse = await response.json();

        const ids = (Array.isArray(data.favorites) ? data.favorites : [])
          .map((item) => String(item.accommodation_id ?? item.id ?? ""))
          .filter((id) => id !== "");

        if (active) setFavoriteIds(ids);
      } catch (err) {
        console.error("Unable to load favorites:", err);
      }
    };

    void loadFavoriteIds();

    return () => {
      active = false;
    };
  }, []);

  const toggleFavorite = async (accommodationId: string) => {
    const token = getToken();

    if (!token) {
      navigate("/login");
      return;
    }

    if (savingId !== null) return;

    const alreadySaved = favoriteIds.includes(accommodationId);

    try {
      setSavingId(accommodationId);
      setError("");

      const response = await fetch(
        `${API_BASE_URL}/favorites/${encodeURIComponent(accommodationId)}`,
        {
          method: alreadySaved ? "DELETE" : "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        }
      );

      const data: { message?: string } =
        await response.json().catch(() => ({}));

      if (response.status === 401) {
        navigate("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(data.message ?? "Unable to update your favorites.");
      }

      setFavoriteIds((current) => {
        if (alreadySaved) {
          return current.filter((id) => id !== accommodationId);
        }

        return current.includes(accommodationId)
          ? current
          : [...current, accommodationId];
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update your favorites."
      );
    } finally {
      setSavingId(null);
    }
  };

  const reserveRoom = (stayId: string) => {
    navigate(`/reservations?accommodationId=${encodeURIComponent(stayId)}`);
  };

  const getShareDetails = (stay: Stay) => {
    const url = `${window.location.origin}/accommodations/${encodeURIComponent(stay.id)}`;
    const text = `Discover ${stay.accommodation} on La Villa Lekker Stays.\n\n${stay.location}\n\n${stay.description || "Explore this accommodation and make your reservation."}`;

    return { url, text, fullText: `${text}\n\nView accommodation: ${url}` };
  };

  const shareStay = async (stay: Stay) => {
    const details = getShareDetails(stay);

    setShareMessage("");
    setSharingId(stay.id);

    try {
      if (navigator.share) {
        await navigator.share({
          title: stay.accommodation,
          text: details.text,
          url: details.url,
        });
        setShareMessage(`${stay.accommodation}: sharing menu opened.`);
      } else {
        await copyText(details.fullText);
        setShareMessage(`${stay.accommodation}: details and link copied.`);
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;

      setShareMessage(
        err instanceof Error ? err.message : "Unable to share this accommodation."
      );
    } finally {
      setSharingId(null);
    }
  };

  const copyStayLink = async (stay: Stay) => {
    const { url } = getShareDetails(stay);

    try {
      await copyText(url);
      setShareMessage(`${stay.accommodation}: link copied successfully.`);
    } catch (err) {
      setShareMessage(
        err instanceof Error ? err.message : "Unable to copy the link."
      );
    }
  };

  const buttonStyle = (
    background: string,
    color: string,
    border: string
  ): CSSProperties => ({
    flex: 1,
    padding: "12px 14px",
    borderRadius: 7,
    background,
    color,
    border: `1px solid ${border}`,
    fontWeight: 600,
    fontSize: 13,
    cursor: "pointer",
  });

  return (
    <div
      style={{
        background: "#FAF9F6",
        minHeight: "100vh",
        fontFamily: "system-ui, sans-serif",
        padding: "40px 24px",
      }}
    >
      <header
        style={{
          maxWidth: 1200,
          margin: "0 auto 40px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 20,
          flexWrap: "wrap",
        }}
      >
        <div>
          <strong
            onClick={() => navigate("/")}
            style={{
              color: "#1B4D3E",
              fontSize: 26,
              cursor: "pointer",
            }}
          >
            La Villa
          </strong>

          <p
            style={{
              margin: "4px 0 0",
              color: "#64748b",
              fontSize: 14,
            }}
          >
            All available accommodations posted live from the backoffice portal.
          </p>
        </div>

        <div
          style={{
            display: "flex",
            gap: 10,
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          <NotificationBell />

          <button
            type="button"
            onClick={() => navigate("/favorites")}
            style={buttonStyle("#1B4D3E", "#fff", "#1B4D3E")}
          >
            ♥ My Favorites
          </button>

          <button
            type="button"
            onClick={() => navigate("/")}
            style={buttonStyle("transparent", "#475569", "#cbd5e1")}
          >
            ← Back to Home
          </button>
        </div>
      </header>

      <main style={{ maxWidth: 1200, margin: "0 auto" }}>
        {error && (
          <p
            role="alert"
            style={{
              padding: "12px 16px",
              marginBottom: 20,
              color: "#b91c1c",
              background: "#fef2f2",
              borderRadius: 8,
            }}
          >
            {error}
          </p>
        )}

        {shareMessage && (
          <p
            role="status"
            style={{
              padding: "12px 16px",
              marginBottom: 20,
              color: "#166534",
              background: "#f0fdf4",
              border: "1px solid #bbf7d0",
              borderRadius: 8,
            }}
          >
            {shareMessage}
          </p>
        )}

        {loading ? (
          <p
            style={{
              textAlign: "center",
              padding: 40,
              color: "#64748b",
            }}
          >
            Loading available properties...
          </p>
        ) : stays.length === 0 ? (
          <p
            style={{
              padding: 40,
              textAlign: "center",
              color: "#64748b",
            }}
          >
            No published accommodations are currently available.
          </p>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
              gap: 30,
            }}
          >
            {stays.map((stay) => {
              const isFavorite = favoriteIds.includes(stay.id);
              const fallbackImage = getFallbackStayImage(stay.id);
              const imageUrl =
                (stay.images.length > 0
                  ? getImageUrl(stay.images[0]).trim()
                  : "") || fallbackImage;
              const shareDetails = getShareDetails(stay);
              const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
                shareDetails.fullText
              )}`;

              return (
                <article
                  key={stay.id}
                  style={{
                    background: "#fff",
                    border: "1px solid #E2E8F0",
                    borderRadius: 10,
                    overflow: "hidden",
                    boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
                  }}
                >
                  <div
                    style={{
                      height: 210,
                      background: "#E8EFEB",
                      overflow: "hidden",
                      position: "relative",
                    }}
                  >
                    <div
                      style={{
                        position: "absolute",
                        inset: 0,
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "center",
                        alignItems: "center",
                        gap: 8,
                        color: "#64748b",
                        fontSize: 13,
                      }}
                    >
                      <span style={{ fontSize: 30 }}>⌂</span>
                      <span>Property image unavailable</span>
                    </div>

                    {imageUrl && (
                      <img
                        src={imageUrl}
                        alt={`${stay.accommodation} accommodation`}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        style={{
                          position: "relative",
                          zIndex: 1,
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                          display: "block",
                        }}
                        onError={(event) => {
                          if (event.currentTarget.src !== fallbackImage) {
                            event.currentTarget.src = fallbackImage;
                          } else {
                            event.currentTarget.style.display = "none";
                          }
                        }}
                      />
                    )}

                    <button
                      type="button"
                      aria-label={
                        isFavorite ? "Remove from favorites" : "Save to favorites"
                      }
                      title={
                        isFavorite ? "Remove from favorites" : "Save to favorites"
                      }
                      disabled={savingId === stay.id}
                      onClick={() => void toggleFavorite(stay.id)}
                      style={{
                        position: "absolute",
                        zIndex: 2,
                        top: 12,
                        right: 12,
                        width: 44,
                        height: 44,
                        borderRadius: "50%",
                        border: "1px solid #e2e8f0",
                        background: "#fff",
                        color: isFavorite ? "#dc2626" : "#1B4D3E",
                        fontSize: 25,
                        lineHeight: 1,
                        cursor: savingId === stay.id ? "wait" : "pointer",
                        opacity: savingId === stay.id ? 0.65 : 1,
                        boxShadow: "0 2px 8px rgba(0,0,0,0.12)",
                      }}
                    >
                      {savingId === stay.id ? "…" : isFavorite ? "♥" : "♡"}
                    </button>
                  </div>

                  <div style={{ padding: 20 }}>
                    <h3
                      style={{
                        margin: "0 0 6px",
                        fontSize: 19,
                        color: "#0f172a",
                      }}
                    >
                      {stay.accommodation}
                    </h3>

                    <p
                      style={{
                        margin: "0 0 12px",
                        color: "#64748b",
                        fontSize: 14,
                      }}
                    >
                      ♧ {stay.location}
                    </p>

                    {stay.description && (
                      <p
                        style={{
                          margin: "0 0 16px",
                          color: "#475569",
                          fontSize: 14,
                          lineHeight: 1.6,
                        }}
                      >
                        {stay.description.length > 120
                          ? `${stay.description.slice(0, 120)}...`
                          : stay.description}
                      </p>
                    )}

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 10,
                        paddingTop: 14,
                        borderTop: "1px solid #F1F5F9",
                      }}
                    >
                      <span style={{ color: "#f59e0b", fontWeight: 600 }}>
                        ★ {stay.starRating || "Unrated"}
                      </span>

                      <strong style={{ color: "#1B4D3E" }}>
                        {stay.nightlyRate !== "" &&
                        stay.nightlyRate !== null &&
                        stay.nightlyRate !== undefined
                          ? `${money(stay.nightlyRate)} / night`
                          : "Price on request"}
                      </strong>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        gap: 10,
                        marginTop: 18,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            `/accommodations/${encodeURIComponent(stay.id)}`
                          )
                        }
                        style={buttonStyle("#fff", "#1B4D3E", "#1B4D3E")}
                      >
                        View details
                      </button>

                      <button
                        type="button"
                        onClick={() => reserveRoom(stay.id)}
                        style={buttonStyle("#1B4D3E", "#fff", "#1B4D3E")}
                      >
                        Reserve a Room
                      </button>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        gap: 8,
                        marginTop: 10,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => void shareStay(stay)}
                        disabled={sharingId === stay.id}
                        style={buttonStyle("#F8FAFC", "#1B4D3E", "#CBD5E1")}
                      >
                        {sharingId === stay.id ? "Sharing..." : "↗ Share"}
                      </button>

                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          ...buttonStyle("#F0FDF4", "#166534", "#BBF7D0"),
                          textAlign: "center",
                          textDecoration: "none",
                          boxSizing: "border-box",
                        }}
                      >
                        WhatsApp
                      </a>

                      <button
                        type="button"
                        onClick={() => void copyStayLink(stay)}
                        style={buttonStyle("#fff", "#475569", "#CBD5E1")}
                      >
                        Copy link
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

export default DiscoverStays;
