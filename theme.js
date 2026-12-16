(function(){
  document.documentElement.classList.add('js');
  var sel='.pillar,.compare-card,.step,.faq-item,.ba-pair,.contact-card,.about-stat,.form-card,.proj-head,.gallery-grid img,.cta-band h2,.cta-band p,.cta-band a,.pillars-label';
  var els=[].slice.call(document.querySelectorAll(sel));
  els.forEach(function(e){e.classList.add('reveal')});
  if(!('IntersectionObserver' in window)){els.forEach(function(e){e.classList.add('in')});return}
  var io=new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting){x.target.classList.add('in');io.unobserve(x.target)}})},{rootMargin:'0px 0px -6% 0px',threshold:.08});
  els.forEach(function(e){io.observe(e)});
})();
