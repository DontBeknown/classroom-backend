import arcjet, { detectBot, shield, slidingWindow, tokenBucket } from "@arcjet/node";

const key = process.env.ARCJET_KEY ?? "";

if (!key && process.env.NODE_ENV !== 'test') {
    throw new Error("ARCJET_KEY is required");
}

const aj = arcjet({

    key,
    rules: [
        shield({ mode: "LIVE" }),
        detectBot({
            mode: "LIVE",
            allow: [
                "CATEGORY:SEARCH_ENGINE",
                "CATEGORY:PREVIEW",
            ],
        }),
        slidingWindow({
            mode: "LIVE",
            interval: '2s',
            max: 5
        }),
    ],
});

export default aj;
