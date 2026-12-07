import React from "react";
import highwayPhoto from "./assets/images/highway-unsplash.webp";
import { Navigation, Wind, CloudRain, Snowflake } from "lucide-react";

export default function RoadHero() {
  return (
    <section className="road-hero" aria-labelledby="road-hero-title">
      <div className="road-hero-copy">
        <h1 id="road-hero-title">
          A clearer
          <br /> road ahead.
        </h1>
        <p>Compare the weather. Choose your route.</p>
        <a className="hero-action" href="#trip-planner">
          <Navigation size={17} />
          Plan your trip
        </a>
      </div>
      <div className="road-hero-photo">
        <img
          src={highwayPhoto}
          width="1600"
          height="1067"
          alt="Two semi-trucks traveling on a highway beside mountains in Virginia"
          fetchPriority="high"
        />
        <div
          className="road-hero-caption"
          aria-label="Weather conditions considered"
        >
          <span>
            <Wind size={16} />
            Wind
          </span>
          <span>
            <CloudRain size={16} />
            Rain
          </span>
          <span>
            <Snowflake size={16} />
            Snow
          </span>
        </div>
      </div>
    </section>
  );
}
