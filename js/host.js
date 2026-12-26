/* The host: where this page runs.
   This is the plain-website build. There is no hosted home here, so progress stays in this
   browser, and Settings can copy it to another device. Every other file asks J.host. */
(function () {
  const J = window.J = window.J || {};
  J.host = {
    present: false,
    use: function () { return Promise.resolve(null); },
    hot: null
  };
})();
