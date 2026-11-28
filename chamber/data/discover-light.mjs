/**
 * discover-light.mjs
 * Author: Jayser Pilapil
 * Description: 8 items of interest at Point Nemo - serious / factual content
 *              for the light theme.
 * Version: 1.1.0
 *
 * Card fields (shown on card): name, address, description, image
 * Modal fields (shown in Learn More modal): name, hours, cost, tips, website
 */

export const items = [
  {
    name: "Oceanic Pole of Inaccessibility",
    address: "48 degrees 52 S 123 degrees 23 W, South Pacific Ocean",
    description: "The exact point farthest from any coastline. A GPS-marked buoy bobs here as the loneliest landmark on Earth.",
    image: "images/discover/pole-of-inaccessibility.webp",
    hours: "Always accessible - the ocean never closes.",
    cost: "Free, though chartering a vessel from the nearest port runs approximately $12,000-$18,000 USD.",
    tips: "The ISS passes directly overhead three times per day. Check NASA's Spot the Station site for exact flyover times before departure.",
    website: "https://en.wikipedia.org/wiki/Pole_of_inaccessibility"
  },
  {
    name: "Spacecraft Cemetery",
    address: "South Pacific Re-entry Zone, approximately 48 S 90-120 W",
    description: "The designated deorbit zone for the ISS and over 300 other spacecraft. Rocket stages, satellites, and cargo ships rest on the ocean floor here.",
    image: "images/discover/spacecraft-cemetery.webp",
    hours: "Deorbit events occur on irregular schedules. Check ESA and NASA announcements for upcoming reentries.",
    cost: "Free to observe from the surface. Submersible dive access: approximately $45,000 per person.",
    tips: "Bring a waterproof radio - reentry events are tracked live by ham radio operators worldwide.",
    website: "https://en.wikipedia.org/wiki/Spacecraft_cemetery"
  },
  {
    name: "The Bloop Listening Station",
    address: "Equatorial Pacific Hydrophone Array, approximately 1,000 km NW of Point Nemo",
    description: "The NOAA geophone network that in 1997 recorded the ultra-low-frequency Bloop - an unexplained sound emanating from somewhere near Point Nemo.",
    image: "images/discover/bloop-station.webp",
    hours: "Active 24/7. Public tours are not offered, but the NOAA audio recordings are publicly accessible online.",
    cost: "Free to access audio recordings at NOAA's official sound archive.",
    tips: "The Bloop was later attributed to icequake activity in Antarctica. The recording is available on the NOAA website and is best heard with headphones.",
    website: "https://oceanservice.noaa.gov/facts/bloop.html"
  },
  {
    name: "South Pacific Gyre Drift Zone",
    address: "South Pacific Subtropical Gyre, centered approximately 30 S 130 W",
    description: "The great circular current surrounding Point Nemo. Its calm centre traps floating debris and creates one of the most biologically sparse oceanic deserts on the planet.",
    image: "images/discover/gyre-drift.webp",
    hours: "The gyre operates continuously. Best observed November-March when weather windows are most reliable.",
    cost: "Research expedition access only. Contact NOAA or CSIRO for authorized vessel programs.",
    tips: "The centre of the gyre has extremely low nutrient levels - it is one of the clearest, bluest bodies of water on Earth. Bring a polarised lens camera.",
    website: "https://en.wikipedia.org/wiki/South_Pacific_Gyre"
  },
  {
    name: "ISS Orbital Viewing Platform",
    address: "Above 48 degrees 52 S 123 degrees 23 W (altitude: 408 km)",
    description: "Three times a day the International Space Station passes directly over Point Nemo, making astronauts the closest humans to this location.",
    image: "images/discover/iss-viewing.webp",
    hours: "Visible for approximately 2-5 minutes per pass. Best visible in twilight conditions.",
    cost: "Free to observe with the naked eye. High-powered binoculars recommended.",
    tips: "Use NASA's Spot the Station tool to find exact pass times. The ISS moves fast - it covers the visible sky in under 6 minutes.",
    website: "https://spotthestation.nasa.gov"
  },
  {
    name: "Remoteness Monument",
    address: "1 Pun Intended Plaza, Wordplay Heights, WP 10101",
    description: "A commemorative obelisk marking the furthest point from any land. Numbers etched in stone, which is ironic given there is no stone nearby.",
    image: "images/discover/remoteness-monument.webp",
    hours: "Open daily. Unmanned. Maintained by the Point Nemo Chamber of Commerce.",
    cost: "Free. Selfie stick rental available at the gift shop: $3.",
    tips: "The monument was installed at great logistical expense. The shipping cost per kilogram of granite exceeded the value of the stone itself.",
    website: "https://pncc.example/remoteness-monument"
  },
  {
    name: "Reentry Watch Tower",
    address: "Orbital Avenue, Point Nemo, 00000",
    description: "A glass observation tower built for annual spacecraft reentry events. Complimentary binoculars and hard hats provided. The gift shop sells meteorite fragments.",
    image: "images/discover/reentry-tower.webp",
    hours: "Open during scheduled reentry events only. Sign up for the PNCC event newsletter for dates.",
    cost: "$25 per adult, $15 children under 12. Hard hat deposit: $5 (refunded on return).",
    tips: "Reentries occur most often in December and March following ISS resupply cycles. Book accommodation at least 6 months in advance.",
    website: "https://pncc.example/reentry-watch-tower"
  },
  {
    name: "Deep Blue Dive Centre",
    address: "Abyss Way, Point Nemo, 00000",
    description: "World-record dive school at the edge of the South Pacific abyss, depth 3,900 m. Specialises in total-darkness dives to the hadal zone.",
    image: "images/discover/deep-blue-dive.webp",
    hours: "Monday-Saturday, 06:00-18:00. Night dives available by appointment.",
    cost: "Introductory dive: $280. Full hadal certification course: $4,200. Pressure suit hire included.",
    tips: "Bioluminescent creatures are most active on moonless nights. Book the Thursday twilight dive for the best chance of seeing the anglerfish display.",
    website: "https://pncc.example/deep-blue-dive"
  }
];