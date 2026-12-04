import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import { WelkButton, WelkDropDown, WelkInput } from '@welkui/react';
import '@welkui/react/styles.css';
import logo from '../assets/logo_transparent.png';
import favicon from '../assets/logo_yellow_bg.png';
import './styles.css';

const appName = import.meta.env.VITE_APP_NAME?.trim() || 'Welkmeet';
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;
document.title = `${appName} | Your people are out there`;
document.querySelector('meta[name="description"]').content = `${appName} is where new friendships, meetups, and good times come together in the UAE. Join the early list.`;
document.querySelector('link[rel="icon"]').href = favicon;

const emirates = ['Abu Dhabi', 'Dubai', 'Sharjah', 'Ajman', 'Umm Al Quwain', 'Ras Al Khaimah', 'Fujairah']
  .map((emirate) => ({ label: emirate, value: emirate }));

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

const experiences = [
  {
    number: '01',
    title: 'Find your people',
    description: 'Meet new faces, find your kind of people, and turn a hello into a real friendship.',
    image: 'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=900&q=85',
    alt: 'Friends laughing together outdoors',
    tag: 'NEW FRIENDS',
  },
  {
    number: '02',
    title: 'Make plans happen',
    description: 'Discover meetups, spontaneous hangs, and the kind of plans you actually want to leave home for.',
    image: 'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=900&q=85',
    alt: 'Friends gathered around a table at an event',
    tag: 'GOOD COMPANY',
  },
  {
    number: '03',
    title: 'Bring the energy',
    description: 'Host an event, throw a party, or gather your crew. The next good time can start with you.',
    image: 'https://images.unsplash.com/photo-1527529482837-4698179dc6ce?auto=format&fit=crop&w=900&q=85',
    alt: 'People enjoying a lively party together',
    tag: 'YOUR KIND OF FUN',
  },
];

function scrollToSignup() {
  const panel = document.getElementById('signup-panel');
  const target = window.matchMedia('(max-width: 800px)').matches
    ? (panel && panel.offsetHeight <= window.innerHeight - 24 ? panel : document.getElementById('signup-form'))
    : document.getElementById('join');
  const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  target?.scrollIntoView({ behavior, block: 'start' });
}

function SignupForm() {
  const [status, setStatus] = useState('idle');
  const [message, setMessage] = useState('');
  const [place, setPlace] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    async function findEmirate() {
      try {
        const response = await fetch('https://free.freeipapi.com/api/v1/json/', { signal: controller.signal });
        if (!response.ok) return;
        const location = await response.json();
        if (location.countryCode?.toUpperCase() !== 'AE') return;
        const normalize = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const match = [location.regionName, location.cityName]
          .map((value) => emirates.find((emirate) => normalize(emirate.value) === normalize(value)))
          .find(Boolean);
        if (match) setPlace((current) => current || match.value);
      } catch {
        return;
      }
    }
    findEmirate();
    return () => controller.abort();
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    if (status === 'loading') return;

    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    const rawPhone = String(data.get('phone') || '').trim();
    const phone = rawPhone.replace(/[\s().-]/g, '');
    const selectedPlace = String(data.get('place') || '').trim();

    if (!name || !phone || !selectedPlace) {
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

    setStatus('loading');
    setMessage('');
    try {
      const { error } = await supabase.from('waitlist').insert({ name, phone, place: selectedPlace, ...attribution });
      if (error) {
        setStatus('error');
        setMessage(error.code === '23505' ? 'That phone number is already on the list!' : 'Something went wrong. Please try again.');
        return;
      }
      form.reset();
      setStatus('success');
    } catch {
      setStatus('error');
      setMessage('Could not connect. Please check your connection and try again.');
    }
  }

  if (status === 'success') {
    return (
      <div className="success-message" role="status">
        <img className="success-eyes" src={logo} alt="" />
        <h3>You&apos;re on the list!</h3>
        <p>Thanks for joining us. We can&apos;t wait to meet you.</p>
      </div>
    );
  }

  return (
    <form id="signup-form" className="signup-form" onSubmit={handleSubmit}>
      <WelkInput label="Your name" name="name" placeholder="What should we call you?" autoComplete="name" maxLength={100} required />
      <WelkInput label="Phone number" name="phone" type="tel" placeholder="+971 50 123 4567" autoComplete="tel" maxLength={30} required />
      <WelkDropDown label="Where are you based?" name="place" placeholder="Select your emirate" options={emirates} value={place} onValueChange={setPlace} required />
      {message && <p className="form-error" role="alert">{message}</p>}
      <WelkButton className="submit-button" type="submit" disabled={status === 'loading'}>
        {status === 'loading' ? 'Adding you...' : 'Count me in'} <span aria-hidden="true">↗</span>
      </WelkButton>
      <p className="form-note">By joining, you agree to our <a href="#privacy">Privacy Policy</a> and <a href="#terms">Terms</a>.</p>
    </form>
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
  return (
    <footer className="footer">
      <a className="brand footer-brand" href={import.meta.env.BASE_URL} aria-label={`${appName} home`}><img src={logo} alt="" /><span className="brand-name">{appName}<span>.</span></span></a>
      <p>More life. More people. More stories.</p>
      <div className="footer-links"><a href="#privacy">Privacy</a><a href="#terms">Terms</a><span>Made for the UAE</span></div>
    </footer>
  );
}

function LandingPage() {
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
              <div className="form-topline"><span>COME ON IN</span><img className="form-eyes" src={logo} alt="" /></div>
              <h3>Let&apos;s get to know you.</h3>
              <p>Three little details. A whole lot of possibilities.</p>
              <SignupForm />
            </div>
          </div>
        </section>
        <section className="closing section-wrap"><span>03 / 03</span><p>Strangers today.<br /><strong>Stories tomorrow.</strong></p><img className="closing-eyes" src={logo} alt="" /></section>
      </main>
      <Footer />
    </>
  );
}

function LegalPage({ type }) {
  const privacy = type === 'privacy';
  return <><Header legal /><main className="legal-page section-wrap"><p className="eyebrow">{appName.toUpperCase()} / {privacy ? 'PRIVACY' : 'TERMS'}</p><h1>{privacy ? 'Privacy Policy' : 'Terms & Conditions'}</h1>{privacy ? <><p>When you join the early list, we collect your name, phone number, and place so we can manage the list and contact you about {appName}.</p><p>We use FreeIPAPI to suggest your emirate from your IP address. Your browser sends your IP address to FreeIPAPI for this lookup, and you can change the suggested emirate.</p><p>We temporarily store campaign tags from the link you used in your browser tab and save them with your signup to understand which campaigns bring people to {appName}.</p><p>Signup details are stored with Supabase, our database provider. Please do not submit information about someone else without their permission.</p><p>To request access to or deletion of your information, contact the {appName} team through the channel provided when the service launches.</p></> : <><p>{appName} is in pre-launch. Joining the early list does not guarantee access or a launch date.</p><p>Please provide accurate information and use this website lawfully. The service and its features may change as we build.</p><p>These terms may be updated as {appName} develops.</p></>}<p className="legal-updated">Last updated: December 2026</p></main><Footer /></>;
}

function App() {
  const [page, setPage] = useState(() => window.location.hash.slice(1));

  useEffect(() => {
    function updatePage() {
      setPage(window.location.hash.slice(1));
      window.scrollTo(0, 0);
    }
    window.addEventListener('hashchange', updatePage);
    return () => window.removeEventListener('hashchange', updatePage);
  }, []);

  return page === 'privacy' || page === 'terms' ? <LegalPage type={page} /> : <LandingPage />;
}

createRoot(document.getElementById('root')).render(<App />);