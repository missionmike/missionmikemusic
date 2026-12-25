export const SITE_URL = "https://music.missionmike.dev";
export const PERSONAL_SITE_URL = "https://www.missionmike.dev";

export const person = {
  name: "Michael Dinerstein",
  alternateName: ["Mission Mike", "missionmike"],
  givenName: "Michael",
  familyName: "Dinerstein",
  email: "holler@missionmike.dev",
  jobTitle: "Chief Technology Officer",
  description:
    "Michael Dinerstein is a software developer, content creator, graphic artist, and musician residing in Idaho.",
  imageUrl: `${PERSONAL_SITE_URL}/static/images/missionmike-profile.jpg`,
  locationName: "Idaho",
  occupations: [
    "Software developer",
    "Content creator",
    "Graphic artist",
    "Musician",
  ],
  knowsAbout: [
    "Software development",
    "Full-stack web development",
    "UI/UX design",
    "Graphic design",
    "Content creation",
    "Music production",
  ],
  sameAs: [
    "https://github.com/missionmike",
    "https://www.linkedin.com/in/michaeldinerstein/",
    "https://www.instagram.com/missionmike.dev/",
    "https://www.facebook.com/missionmike",
    "https://www.youtube.com/@missionmike.d",
    "https://www.tiktok.com/@missionmike",
    "https://x.com/missionmikedev",
    "https://twitter.com/missionmikedev",
    "https://music.missionmike.dev/",
    "https://buymeacoffee.com/missionmike",
  ],
} as const;

export const artist = {
  name: "Mission Mike",
  alternateName: ["Monsta Majick"],
  sameAs: [
    "https://music.apple.com/us/artist/mission-mike/1602895662",
    "https://www.youtube.com/@missionmike.d",
  ],
} as const;

export const website = {
  name: "Mission Mike Music",
  alternateName: "music.missionmike.dev",
  description:
    "Public catalog of music by Mission Mike. Listen, download, and open releases on YouTube, Apple Music, and Spotify.",
} as const;
