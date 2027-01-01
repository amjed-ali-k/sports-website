import aubrey from "./fonts/aubrey.ttf?url";
import borel from "./fonts/borel.ttf?url";
import grandHotel from "./fonts/grand-hotel.ttf?url";
import loraBold from "./fonts/lora-bold.ttf?url";
import pacifico from "./fonts/pacifico.ttf?url";
import ralewayBold from "./fonts/raleway-bold.ttf?url";
import raleway from "./fonts/raleway.ttf?url";
import robotoCondensed from "./fonts/roboto-condensed.ttf?url";
import rubik from "./fonts/rubik.ttf?url";

export const DEFAULT_FONT = "Roboto Condensed";

/** The names, ":bold" included, are what saved designs use as `fontFamily`. */
const FONTS: { name: string; weight: number; url: string }[] = [
  { name: "Aubrey", weight: 400, url: aubrey },
  { name: "Borel", weight: 400, url: borel },
  { name: "Grand Hotel", weight: 400, url: grandHotel },
  { name: "Lora:bold", weight: 700, url: loraBold },
  { name: "Pacifico", weight: 400, url: pacifico },
  { name: "Raleway", weight: 400, url: raleway },
  { name: "Raleway:bold", weight: 700, url: ralewayBold },
  { name: DEFAULT_FONT, weight: 400, url: robotoCondensed },
  { name: "Rubik", weight: 400, url: rubik },
];

const loaded = new Map<string, Promise<ArrayBuffer>>();

const load = (url: string) => {
  let data = loaded.get(url);
  if (!data) {
    data = fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.arrayBuffer();
      })
      .catch(() => {
        loaded.delete(url);
        throw new Error("The fonts could not be loaded");
      });
    loaded.set(url, data);
  }
  return data;
};

export const loadFonts = (names: string[]) =>
  Promise.all(
    FONTS.filter(({ name }) => name === DEFAULT_FONT || names.includes(name)).map(
      async ({ name, weight, url }) => ({
        name,
        weight,
        style: "normal" as const,
        data: await load(url),
      })
    )
  );
