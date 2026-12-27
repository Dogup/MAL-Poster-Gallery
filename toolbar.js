// The active tab can be someone else's list. Always resolve the visitor in MAL's own session.
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({url:'https://myanimelist.net/?mpg=profile'});
});
