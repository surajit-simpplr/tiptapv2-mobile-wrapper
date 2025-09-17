import i18n from "i18next";
import Backend from "i18next-http-backend";
import { initReactI18next } from "react-i18next";
import { initAthenaHost } from "@simpplr/athena-utils";
import { initTiptapTranslator } from "@simpplr/tiptap-editor";
import { initNativeVideoTranslation } from "@simpplr/native-video";

const initOptions = {
  locale: "en-US",
  tz: "America/Los_Angeles",
  translatorOptions: {
    namespaces: {},
    appName: "Mobile App",
    loadFromCDN: false,
  },
};

await initAthenaHost(initOptions);
await initTiptapTranslator(initOptions);
await initNativeVideoTranslation(initOptions);

await i18n.use(Backend).use(initReactI18next).init({
  lng: "en",
  fallbackLng: "en",
  debug: true,
});

export default i18n;
