import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import { WelkAccordion, WelkButton, WelkCheckBox, WelkDropDown, WelkInput } from '@welkui/react';
import { Mail } from 'lucide-react';
import { FaFacebookF, FaInstagram, FaLinkedinIn, FaTiktok, FaWhatsapp } from 'react-icons/fa';
import { FaXTwitter } from 'react-icons/fa6';
import Smartlook from 'smartlook-client';
import Dashboard from './Dashboard.jsx';
import '@welkui/react/styles.css';
import logo from '../assets/logo_transparent.webp';
import favicon from '../assets/logo_yellow_bg.webp';
import newFriends from '../assets/graphics/New friends.webp';
import goodCompany from '../assets/graphics/Good Company.webp';
import yourKindOfFun from '../assets/graphics/Your Kind of fun.webp';
import womenOnly from '../assets/graphics/Women Only.webp';
import { countries, formatPhone } from './phone.js';
import { isDuplicateSignup, isNewSignup, isSignupFunctionAvailable } from './signup.js';
import { trackTikTokLead, trackTikTokPage } from './tiktok.js';
import { smartlookKey } from './smartlook.js';
import { convertLegacyRoute, currentPage, pageUrl } from './routes.js';
import './styles.css';

const appName = import.meta.env.VITE_APP_NAME?.trim() || 'Welkmeet';
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;
const metaPixelId = import.meta.env.VITE_META_PIXEL_ID?.trim();
const hostResponseHours = import.meta.env.VITE_HOST_RESPONSE_HOURS?.trim();
const verificationDetails = import.meta.env.VITE_VERIFICATION_DETAILS?.trim();
const meetupMin = import.meta.env.VITE_MEETUP_MIN?.trim();
const meetupMax = import.meta.env.VITE_MEETUP_MAX?.trim();
const existingSignupCount = 317;
const foundingRound = 500;
const foundingGroupUrl = 'https://chat.whatsapp.com/GwM8j8CivcgK5YUYTP1Dam';
document.title = `${appName} | Your people are out there`;
document.querySelector('meta[name="description"]').content = `${appName} is where new friendships, meetups, and good times come together in the UAE. Join the early list.`;
document.querySelector('link[rel="icon"]').href = favicon;

const emirates = ['Abu Dhabi', 'Dubai', 'Sharjah', 'Ajman', 'Umm Al Quwain', 'Ras Al Khaimah', 'Fujairah']
  .map((emirate) => ({ label: emirate, value: emirate }));

const countryOptions = countries.map((country) => ({ label: `${country.flag} ${country.callingCode} ${country.name}`, value: country.code }));

const utmFields = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];

function getAttribution() {
  const params = new URLSearchParams(window.location.search);
  const incoming = Object.fromEntries(utmFields.map((field) => [field, (params.get(field) || '').trim().slice(0, 200) || null]));
  const hasAttribution = Object.values(incoming).some(Boolean);

  try {
    if (hasAttribution) {
      sessionStorage.setItem('welkmeet_utm', JSON.stringify(incoming));
      return incoming;
    }
    const stored = JSON.parse(sessionStorage.getItem('welkmeet_utm') || '{}');
    return Object.fromEntries(utmFields.map((field) => [field, typeof stored?.[field] === 'string' ? stored[field].trim().slice(0, 200) || null : null]));
  } catch {
    return incoming;
  }
}

const attribution = getAttribution();
const sessionId = (() => {
  try {
    const stored = sessionStorage.getItem('welkmeet_session_id');
    if (stored) return stored;
    const id = crypto.randomUUID();
    sessionStorage.setItem('welkmeet_session_id', id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
})();

function trackActivity(activity) {
  if (!supabase) return;
  void supabase.functions.invoke('track-activity', { body: { session_id: sessionId, ...activity } }).then(({ error }) => {
    if (error) console.warn('Activity tracking unavailable.');
  }).catch(() => console.warn('Activity tracking unavailable.'));
}

const experiences = [
  {
    number: '01',
    title: 'Find your people',
    description: 'Meet new faces, find your kind of people, and turn a hello into a real friendship.',
    image: newFriends,
    alt: 'Friends talking over coffee outdoors',
    tag: 'NEW FRIENDS',
  },
  {
    number: '02',
    title: 'Make plans happen',
    description: 'Discover meetups, spontaneous hangs, and the kind of plans you actually want to leave home for.',
    image: goodCompany,
    alt: 'Friends sharing a meal together',
    tag: 'GOOD COMPANY',
  },
  {
    number: '03',
    title: 'Bring the energy',
    description: 'Host an event, throw a party, or gather your crew. The next good time can start with you.',
    image: yourKindOfFun,
    alt: 'Friends enjoying a game together',
    tag: 'YOUR KIND OF FUN',
  },
];

function scrollToSignup() {
  const panel = document.getElementById('signup-panel');
  const target = window.matchMedia('(max-width: 800px)').matches
    ? (panel && panel.offsetHeight <= window.innerHeight - 24 ? panel : document.getElementById('signup-form') || panel)
    : document.getElementById('join');
  const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  target?.scrollIntoView({ behavior, block: 'start' });
}

function SignupForm({ count, refreshCount }) {
  const [status, setStatus] = useState('idle');
  const [message, setMessage] = useState('');
  const [place, setPlace] = useState('');
  const [ipGuessedEmirate, setIpGuessedEmirate] = useState(null);
  const [countryCode, setCountryCode] = useState('AE');
  const countryEdited = useRef(false);
  const [signup, setSignup] = useState(null);
  const [leadTrackingId] = useState(() => crypto.randomUUID());
  const submissionPending = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    async function findEmirate() {
      try {
        const response = await fetch('https://free.freeipapi.com/api/v1/json/', { signal: controller.signal });
        if (!response.ok) return;
        const location = await response.json();
        const country = String(location.countryCode || '').toUpperCase();
        if (!countryEdited.current && countries.some((item) => item.code === country)) setCountryCode(country);
        if (location.countryCode?.toUpperCase() !== 'AE') return;
        const normalize = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const match = [location.regionName, location.cityName]
          .map((value) => emirates.find((emirate) => normalize(emirate.value) === normalize(value)))
          .find(Boolean);
        if (match) {
          setIpGuessedEmirate(match.value);
          setPlace((current) => current || match.value);
        }
      } catch {
        return;
      }
    }
    findEmirate();
    return () => controller.abort();
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submissionPending.current || status === 'success') return;

    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    const email = String(data.get('email') || '').trim() || null;
    const rawPhone = String(data.get('phone') || '').trim();
    const phone = formatPhone(countryCode, rawPhone);
    const selectedPlace = String(data.get('place') || '').trim();
    const wantsToHost = data.has('wants_to_host');

    if (!name || !rawPhone || !selectedPlace) {
      setStatus('error');
      setMessage('Please fill in all three fields.');
      return;
    }
    if (!/^\+?\d{7,15}$/.test(phone)) {
      setStatus('error');
      setMessage('Please enter a valid phone number with 7 to 15 digits.');
      return;
    }
    if (!supabase) {
      setStatus('error');
      setMessage('Signups are not available just yet. Please try again later.');
      return;
    }

    submissionPending.current = true;
    setStatus('loading');
    setMessage('');
    try {
      const entry = { name, phone, email, lead_tracking_id: leadTrackingId, visitor_session_id: sessionId, place: selectedPlace, ip_guessed_emirate: ipGuessedEmirate, wants_to_host: wantsToHost, ...attribution };
      const eventId = crypto.randomUUID();
      const metaTracking = metaPixelId && /^\d+$/.test(metaPixelId) && window.fbq;
      const useSignupFunction = metaTracking && await isSignupFunctionAvailable(supabaseUrl);
      let error;
      let status;
      let created = false;
      if (useSignupFunction) {
        const cookies = Object.fromEntries(document.cookie.split('; ').map((cookie) => {
          const separator = cookie.indexOf('=');
          return [cookie.slice(0, separator), cookie.slice(separator + 1)];
        }));
        const response = await supabase.functions.invoke('waitlist-signup', { body: { entry, event_id: eventId, pixel_id: metaPixelId, fbp: cookies._fbp, fbc: cookies._fbc } });
        error = response.error;
        created = isNewSignup(response);
        if (error?.context instanceof Response) {
          const details = await error.context.json().catch(() => ({}));
          if (details.code === '23505') error.code = details.code;
        }
      } else {
        if (metaTracking) console.warn('Signup function unavailable; server-side conversion was not sent.');
        const response = await supabase.from('waitlist').insert(entry);
        ({ error, status } = response);
        created = isNewSignup(response, true);
      }
      if (error) {
        setStatus('error');
        setMessage(isDuplicateSignup(error, status) ? 'This phone number or email is already registered.' : 'Something went wrong. Please try again.');
        return;
      }
      if (metaTracking) {
        try {
          window.fbq('track', 'Lead', { content_name: 'waitlist', emirate: selectedPlace, wants_to_host: wantsToHost }, { eventID: eventId });
        } catch {
          console.error('Meta browser conversion delivery failed');
        }
      }
      if (!created) console.warn('Signup response did not confirm a new registration; TikTok Lead was not sent.');
      trackTikTokLead(eventId, created);
      try { window.rdt?.('track', 'Lead'); } catch { console.error('Reddit conversion delivery failed'); }
      if (smartlookKey) {
        try { Smartlook.identify(leadTrackingId, {}); } catch { console.warn('Smartlook identification unavailable.'); }
      }
      form.reset();
      setSignup({ firstName: name.split(/\s+/)[0], wantsToHost });
      setStatus('success');
      refreshCount(true);
    } catch {
      setStatus('error');
      setMessage('Could not connect. Please check your connection and try again.');
    } finally {
      submissionPending.current = false;
    }
  }

  if (status === 'success') {
    // count is refreshed after signup, so it already includes this person
    const foundingCap = count !== null ? Math.ceil(count / foundingRound) * foundingRound : null;
    const spotsLeft = foundingCap !== null ? foundingCap - count : null;
    return (
      <div className="success-message" role="status">
        <img className="success-eyes" src={logo} alt="" />
        <h3>You&apos;re in, {signup.firstName}!</h3>
        {count !== null && <p className="list-position">You&apos;re <span className="position-sticker">#{count.toLocaleString()}</span> on the {appName} list.</p>}
        {foundingCap !== null && (
          <div className="founding-spot">
            <span className="founding-tag">FOUNDER</span>
            <h4>You&apos;ve got a founding spot.</h4>
            <p>The first <span className="marked">{foundingCap.toLocaleString()}</span> get first invites to pre-launch meetups, hangs and games, plus early access to the app and a free subscription.</p>
            <p className="spots-left">{spotsLeft > 0 ? <><strong>{spotsLeft.toLocaleString()}</strong> founding {spotsLeft === 1 ? 'spot' : 'spots'} left</> : 'You took the last founding spot.'}</p>
          </div>
        )}
        <div className="community-join">
          <WelkButton className="community-button" onClick={() => window.open(foundingGroupUrl, '_blank', 'noopener,noreferrer')}><FaWhatsapp className="share-icon" aria-hidden="true" />Join the founding crew <span aria-hidden="true">↗</span></WelkButton>
          <p className="community-note">Opens WhatsApp. Join the early founding members group.</p>
        </div>
        {signup.wantsToHost && <p>Thanks for wanting to host! We&apos;ll message you on WhatsApp{hostResponseHours && /^\d+$/.test(hostResponseHours) ? ` within ${hostResponseHours} hours` : ''}.</p>}
      </div>
    );
  }

  return (
    <>
    <div className="form-topline"><span>COME ON IN</span><img className="form-eyes" src={logo} alt="" /></div>
    <h3>Let&apos;s get to know you.</h3>
    {count !== null && <p className="form-count">{count.toLocaleString()} people are already in. Your people might be next.</p>}
    <form id="signup-form" className="signup-form" onSubmit={handleSubmit}>
      <WelkInput label="Your name" name="name" placeholder="What should we call you?" autoComplete="name" maxLength={100} required />
      <WelkInput label="Email (optional)" name="email" type="email" placeholder="you@example.com" autoComplete="email" maxLength={254} />
      <div className="phone-field">
        <div className="country-code">
          <WelkDropDown label="Country code" options={countryOptions} value={countryCode} onValueChange={(value) => { countryEdited.current = true; setCountryCode(value); }} searchable />
          <span className="country-code-display" aria-hidden="true">{countries.find((country) => country.code === countryCode)?.flag} {countries.find((country) => country.code === countryCode)?.callingCode}</span>
        </div>
        <WelkInput label="WhatsApp number" name="phone" type="tel" placeholder="50 123 4567" autoComplete="off" maxLength={30} required />
      </div>
      <WelkDropDown label="Where are you based?" name="place" placeholder="Select your emirate" options={emirates} value={place} onValueChange={setPlace} required searchable />
      <WelkCheckBox label="I want to host meetups" name="wants_to_host" onChange={(event) => trackActivity({ kind: 'event', lead_tracking_id: leadTrackingId, event_type: event.target.checked ? 'host_checked' : 'host_unchecked' })} />
      {message && <p className="form-error" role="alert">{message}</p>}
      <WelkButton className="submit-button" type="submit" disabled={status === 'loading'}>
        {status === 'loading' ? 'Adding you...' : 'Join the Waitlist'} <span aria-hidden="true">↗</span>
      </WelkButton>
      <p className="form-note">By joining, you agree to our <a href={pageUrl('privacy', import.meta.env.BASE_URL)}>Privacy Policy</a> and <a href={pageUrl('terms', import.meta.env.BASE_URL)}>Terms</a>, and to hear from us on WhatsApp.</p>
    </form>
    </>
  );
}

function Header({ legal = false }) {
  return (
    <header className={legal ? 'site-header legal-header' : 'site-header'}>
      <a className="brand" href={import.meta.env.BASE_URL} aria-label={`${appName} home`}><img src={logo} alt="" /><span className="brand-name">{appName}<span>.</span></span></a>
      <div className="header-right">
        <span className="header-location"><span className="uae-flag" role="img" aria-label="UAE flag" /> <span className="location-text">MADE FOR THE UAE</span></span>
        {legal ? <a className="header-link" href={import.meta.env.BASE_URL}>Back home <span aria-hidden="true">↗</span></a> : <WelkButton onClick={scrollToSignup}>Join <span aria-hidden="true">↗</span></WelkButton>}
      </div>
    </header>
  );
}

function Footer() {
  const socialLinks = [
    { label: 'Instagram', url: import.meta.env.VITE_INSTAGRAM_URL || 'https://www.instagram.com/welkmeet/', icon: FaInstagram },
    { label: 'Facebook', url: import.meta.env.VITE_FACEBOOK_URL || 'https://www.facebook.com/profile.php?id=61597255109056', icon: FaFacebookF },
    { label: 'LinkedIn', url: import.meta.env.VITE_LINKEDIN_URL || 'https://www.linkedin.com/company/welkmeet/', icon: FaLinkedinIn },
    { label: 'TikTok', url: import.meta.env.VITE_TIKTOK_URL || 'https://www.tiktok.com/@welkmeet', icon: FaTiktok },
    { label: 'X', url: import.meta.env.VITE_X_URL || 'https://x.com/welkmeet', icon: FaXTwitter },
    { label: 'WhatsApp Channel', url: import.meta.env.VITE_WHATSAPP_CHANNEL_URL || 'https://chat.whatsapp.com/GwM8j8CivcgK5YUYTP1Dam', icon: FaWhatsapp },
  ].filter(({ url }) => url);
  const contactEmail = 'hello@welkmeet.com';
  return (
    <footer className="footer">
      <div className="footer-main">
        <div className="footer-intro">
          <a className="brand footer-brand" href={import.meta.env.BASE_URL} aria-label={`${appName} home`}><img src={logo} alt="" /><span className="brand-name">{appName}<span>.</span></span></a>
          <p>More life. More people.<br />More stories.</p>
        </div>
        <div className="footer-social">
          <p className="footer-label">FIND US HERE</p>
          <div className="social-links">{socialLinks.map(({ label, url, icon: Icon }) => <a key={label} href={url} target="_blank" rel="noopener noreferrer" aria-label={label} title={label}><Icon aria-hidden="true" /></a>)}</div>
        </div>
        <div className="footer-contact">
          <p className="footer-label">SAY HELLO</p>
          <a href={`mailto:${contactEmail}`}><Mail aria-hidden="true" />{contactEmail}</a>
        </div>
      </div>
      <div className="footer-bottom"><span>© 2026 {appName}</span><nav aria-label="Legal"><a href={pageUrl('privacy', import.meta.env.BASE_URL)}>Privacy</a><a href={pageUrl('terms', import.meta.env.BASE_URL)}>Terms</a></nav></div>
    </footer>
  );
}

function LandingPage() {
  const [count, setCount] = useState(null);

  async function refreshCount(clear = false) {
    if (!supabase) return;
    if (clear) setCount(null);
    try {
      const { data, error } = await supabase.rpc('get_waitlist_count');
      if (!error && data !== null && Number.isSafeInteger(Number(data)) && Number(data) >= 0) setCount(Number(data) + existingSignupCount);
    } catch {
      return;
    }
  }

  useEffect(() => { refreshCount(); }, []);

  const faqs = [
    ['Is Welkmeet free?', 'Yes. Joining, hosting and going to meetups is free, and hosts can never charge you.'],
    ...(verificationDetails ? [['How does verification work?', verificationDetails]] : []),
    ['Who sees my phone number?', 'No one else. We use it only to verify you and to keep you updated. Hosts and other members never see it.'],
    ['Who sees where a meetup is?', 'Only the people the host approves. Everyone else sees the area, not the exact place.'],
    ['What are women-only circles?', 'Meetups hosted by women, for women. Only verified women can request to join.'],
    ...(meetupMin && meetupMax && /^\d+$/.test(meetupMin) && /^\d+$/.test(meetupMax) && Number(meetupMin) <= Number(meetupMax) ? [['How big are meetups?', `Small: usually ${meetupMin} to ${meetupMax} people. Big enough to be relaxed, small enough to really talk.`]] : []),
    ['What if something feels off?', 'You can leave any meetup, report anyone from their profile, and our team reviews every report.'],
    ['Can I host?', 'Yes. Tick "I want to host meetups" when you join and we\'ll reach out on WhatsApp.'],
  ];
  return (
    <>
      <Header />
      <main>
        <section className="hero">
          <div className="hero-content">
            <p className="eyebrow"><span className="eyebrow-dot" /><span className="uae-flag hero-flag" role="img" aria-label="UAE flag" /> GOOD PEOPLE. GOOD PLANS. UAE.</p>
            <h1>{appName}<span className="hero-period">.</span><br /><span>Your people<br />are out there.</span></h1>
            <p className="hero-copy">New friends, great plans, and more reasons to get out there. Let&apos;s make meeting people the fun part.</p>
            <p className="hero-copy hero-specific">Small, verified meetups in Dubai &amp; Abu Dhabi. Women-only circles available.</p>
            <WelkButton className="hero-button" onClick={scrollToSignup}>Get on the list <span aria-hidden="true">↗</span></WelkButton>
            {count !== null && <p className="hero-count">👀 {count.toLocaleString()} people on the list</p>}
            <p className="hero-caption"><span aria-hidden="true" /> A LITTLE MORE SOCIAL, A LOT MORE YOU.</p>
          </div>
          <div className="hero-side-note" aria-hidden="true">THE BEST PLANS START WITH HELLO</div>
        </section>

        <div className="ticker" aria-hidden="true"><div>MEET YOUR PEOPLE <span /> MAKE SOME PLANS <span /> GOOD TIMES AHEAD <span /> MEET YOUR PEOPLE <span /> MAKE SOME PLANS <span /> GOOD TIMES AHEAD <span /></div></div>

        <section className="intro section-wrap" id="about">
          <div className="section-label"><span>THE {appName.toUpperCase()} WAY</span><span>01 / 03</span></div>
          <div className="intro-heading"><h2>Life&apos;s better<br /><span>together.</span></h2><p>For the new-in-town, the always-down, and everyone in between. {appName} is your place to find connection in the UAE.</p></div>
          <div className="experience-grid">
            {experiences.map((item) => (
              <article className="experience" key={item.number}>
                <div className="experience-image"><img src={item.image} alt={item.alt} loading="lazy" /><span className="image-tag">{item.tag}</span></div>
                <div className="experience-title"><span>{item.number} /</span><h3>{item.title}</h3></div>
                <p>{item.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="women-section" aria-labelledby="women-heading">
          <div className="women-inner section-wrap">
            <div className="women-copy">
              <p className="join-kicker">WOMEN-ONLY CIRCLES</p>
              <h2 id="women-heading">Good company,<br />on your terms.</h2>
              <p>Meetups hosted by women, for women. From coffee and conversations to new plans around the city, these circles are a space to meet women near you.</p>
              <p>Only verified women can request to join.</p>
              <WelkButton onClick={scrollToSignup}>Join the early list <span aria-hidden="true">↗</span></WelkButton>
            </div>
            <div className="women-image"><img src={womenOnly} alt="Women sharing tea and conversation" loading="lazy" /></div>
          </div>
        </section>

        <section className="join-section" id="join">
          <div className="join-inner section-wrap">
            <div className="join-copy">
              <div className="section-label"><span>THE EARLY LIST</span><span>02 / 03</span></div>
              <p className="join-kicker">A GOOD PLACE TO START</p>
              <h2>Good times<br />are <span>calling.</span></h2>
              <p>We&apos;re getting ready to bring {appName} to the UAE. Leave your details and be part of what&apos;s next.</p>
              <div className="hand-note">See you out there! <span aria-hidden="true">↗</span></div>
            </div>
            <div className="form-panel" id="signup-panel">
              <SignupForm count={count} refreshCount={refreshCount} />
            </div>
          </div>
        </section>
        <section className="founder-section">
          <div className="founder-inner section-wrap">
            <div className="founder-art"><img src={logo} alt="" /></div>
            <div className="founder-copy">
              <p className="join-kicker">A NOTE FROM THE FOUNDER</p>
              <h2>Why we&apos;re building {appName}</h2>
              <p>Almost everyone here came from somewhere else. That&apos;s what makes this place exciting, and it&apos;s also why many of us spend our first months with plenty of contacts but no one to call on a Friday.</p>
              <p>Group chats are noisy. Big events feel awkward. Meeting strangers from the internet doesn&apos;t always feel safe, especially for women.</p>
              <p>{appName} is our answer: small, verified meetups with people who live near you, and circles for women who&apos;d rather meet women. No pressure, no swiping, just good plans with good people.</p>
              <p>Your people are out there. We&apos;re here to help you find them.</p>
              <p className="founder-signature">- CEO, {appName}</p>
            </div>
          </div>
        </section>
        <section className="closing section-wrap"><span>03 / 03</span><p>Strangers today.<br /><strong>Stories tomorrow.</strong></p><img className="closing-eyes" src={logo} alt="" /></section>
        <section className="faq-section">
          <div className="faq-inner section-wrap">
            <div className="faq-copy"><p className="join-kicker">THE DETAILS</p><h2>Before you ask</h2><div className="faq-list">{faqs.map(([question, answer]) => <WelkAccordion key={question} title={question}>{answer}</WelkAccordion>)}</div></div>
            <div className="faq-photo"><img src={womenOnly} alt="Women sharing tea and conversation" loading="lazy" /><span>WOMEN-ONLY CIRCLES</span></div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}

function LegalPage({ type }) {
  const privacy = type === 'privacy';
  return <><Header legal /><main className="legal-page section-wrap"><p className="eyebrow">{appName.toUpperCase()} / {privacy ? 'PRIVACY' : 'TERMS'}</p><h1>{privacy ? 'Privacy Policy' : 'Terms & Conditions'}</h1>{privacy ? <><p>When you join the early list, we collect your name, WhatsApp number, optional email, emirate, and whether you want to host, so we can manage the list and contact you about {appName}.</p><p>We use FreeIPAPI to suggest your emirate from your IP address. Your browser sends your IP address to FreeIPAPI for this lookup, and we save the suggested emirate alongside your choice.</p><p>We store page visits, IP addresses, campaign tags and a session identifier to understand traffic. We also record interactions with the host checkbox and sharing buttons and link them to your signup when possible.</p><p>When Smartlook is enabled, it records website interactions to help us understand the visitor journey. Form values, email addresses, phone numbers and IP addresses are excluded from the recording settings.</p><p>When Meta tracking is enabled, Meta receives a signup event, hashed phone number and first name, and available browser and network identifiers to help measure our ads. Meta may use browser cookies for this purpose.</p><p>We use the TikTok Pixel to measure our TikTok ads. TikTok receives page views and a signup event, along with browser and network identifiers such as your IP address and device information. TikTok may use browser cookies for this purpose. Your name, phone number and email are not sent to TikTok.</p><p>We use the Reddit Pixel to measure our Reddit ads. Reddit receives page visits and a signup event, along with browser and network identifiers. Reddit may use browser cookies for this purpose. Your name, phone number and email are not sent to Reddit.</p><p>Signup and activity details are stored with Supabase, our database provider. Please do not submit information about someone else without their permission.</p><p>To request access to or deletion of your information, contact <a href="mailto:hello@welkmeet.com">hello@welkmeet.com</a>.</p></> : <><p>{appName} is in pre-launch. Joining the early list does not guarantee access or a launch date.</p><p>Please provide accurate information and use this website lawfully. The service and its features may change as we build.</p><p>These terms may be updated as {appName} develops.</p></>}<p className="legal-updated">Last updated: December 2026</p></main><Footer /></>;
}

function DeleteAccountPage() {
  return (
    <main className="legal-page section-wrap">
      <p className="eyebrow">{appName.toUpperCase()} / ACCOUNT DELETION</p>
      <h1>Delete your account</h1>
      <p>At {appName}, we value your privacy and respect your control over your personal data.</p>
      <h2>How to request account deletion</h2>
      <p>While signed in to the {appName} app, go to <strong>Settings &rarr; Account &rarr; Delete Account</strong> and follow the instructions to submit your request.</p>
      <h2>What happens next</h2>
      <p>Your account and its associated data will be deleted within <strong>2-3 working days</strong>. Once deletion is complete, you will no longer be able to sign in to that account.</p>
      <h2>Signing in cancels your request</h2>
      <p>If you sign in again before deletion is complete, your account deletion request will be cancelled. If you still want to delete your account, you will need to submit a new request from Settings &rarr; Account &rarr; Delete Account.</p>
    </main>
  );
}

function App() {
  const [page, setPage] = useState(() => currentPage(window.location, import.meta.env.BASE_URL));
  const firstMetaPage = useRef(true);

  useEffect(() => {
    document.title = page === 'delete-account' ? `Delete your account | ${appName}` : `${appName} | Your people are out there`;
    document.querySelector('meta[name="description"]').content = page === 'delete-account'
      ? `Learn how to request deletion of your ${appName} account and associated data from within the app.`
      : `${appName} is where new friendships, meetups, and good times come together in the UAE. Join the early list.`;
  }, [page]);

  useEffect(() => {
    function updatePage() {
      convertLegacyRoute(window.location, window.history, import.meta.env.BASE_URL);
      const nextPage = currentPage(window.location, import.meta.env.BASE_URL);
      if (nextPage === 'dashboard' && smartlookKey) {
        try { if (Smartlook.initialized()) Smartlook.pause(); } catch { console.warn('Smartlook pause unavailable.'); }
      }
      setPage(nextPage);
      window.scrollTo(0, 0);
    }
    window.addEventListener('hashchange', updatePage);
    window.addEventListener('popstate', updatePage);
    return () => { window.removeEventListener('hashchange', updatePage); window.removeEventListener('popstate', updatePage); };
  }, []);

  useEffect(() => {
    trackTikTokPage(page);
    if (page === 'dashboard') return;
    // index.html already sends the first PageView
    if (!firstMetaPage.current) {
      try { window.fbq?.('track', 'PageView'); } catch { console.error('Meta page-view delivery failed'); }
    }
    firstMetaPage.current = false;
    const pagePath = window.location.pathname;
    trackActivity({ kind: 'visit', page_path: pagePath, ...attribution });
    if (smartlookKey) {
      try {
        if (Smartlook.initialized()) { Smartlook.resume(); Smartlook.navigation(pagePath); }
        else {
          Smartlook.init(smartlookKey, { region: 'eu' });
          Smartlook.record({ forms: false, ips: false, emails: false, numbers: false });
        }
      } catch { console.warn('Smartlook recording unavailable.'); }
    }
  }, [page]);

  useEffect(() => {
    if (page === 'dashboard') return;
    // Meta has no standard scroll event, so this is a custom one, sent once per page view
    function handleScroll() {
      if (window.scrollY <= 0) return;
      window.removeEventListener('scroll', handleScroll);
      try { window.fbq?.('trackCustom', 'ScrollView', { page_path: window.location.pathname }); } catch { console.error('Meta scroll event delivery failed'); }
    }
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [page]);

  if (page === 'dashboard') return <Dashboard client={supabase} appName={appName} />;
  if (page === 'delete-account') return <DeleteAccountPage />;
  return page === 'privacy' || page === 'terms' ? <LegalPage type={page} /> : <LandingPage />;
}

createRoot(document.getElementById('root')).render(<App />);