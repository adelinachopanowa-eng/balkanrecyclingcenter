// Click-to-play YouTube videos: <div class="video-embed" data-video-id="...">.
// Nothing loads from YouTube until the visitor presses play.
// Optional data-video-start / data-video-end (in seconds) play only an excerpt.
(function () {
  document.querySelectorAll('.video-embed').forEach(function (box) {
    box.querySelector('.video-embed__play').addEventListener('click', function () {
      var params = 'autoplay=1&rel=0';
      if (box.dataset.videoStart) params += '&start=' + box.dataset.videoStart;
      if (box.dataset.videoEnd) params += '&end=' + box.dataset.videoEnd;
      var iframe = document.createElement('iframe');
      iframe.src = 'https://www.youtube-nocookie.com/embed/' + box.dataset.videoId + '?' + params;
      iframe.title = box.dataset.videoTitle;
      iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
      iframe.allowFullscreen = true;
      box.replaceChildren(iframe);
      iframe.focus();
    });
  });
})();
