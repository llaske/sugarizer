define(["sugar-web/activity/activity","sugar-web/env","sugar-web/graphics/radiobuttonsgroup","mustache","moment-with-locales.min","l10n","tutorial","sugar-web/graphics/palette"], function (activity,env,radioButtonsGroup,mustache,moment, l10n, tutorial, palette) {

    // Alias localization helper
    var l10n_s = l10n;
    // Manipulate the DOM only when it is ready.
    requirejs(['domReady!'], function (doc) {

        // Initialize the activity.
        activity.setup();
        setTranslatedStrings();

        env.getEnvironment(function(err, environment) {
            currentenv = environment;

            // Set current language to Sugarizer
            var defaultLanguage = (typeof chrome != 'undefined' && chrome.app && chrome.app.runtime) ? chrome.i18n.getUILanguage() : navigator.language;
            var language = environment.user ? environment.user.language : defaultLanguage;
            l10n.init(language);

            // Load from datastore
            if (!environment.objectId) {
                console.log("New instance");
            } else {
                activity.getDatastoreObject().loadAsText(function(error, metadata, data) {
                    if (data.selectedTimezoneId) {
                        restoredTimezoneId = data.selectedTimezoneId;
                    }
                    if (error==null && data!=null) {
                        show_am_pm = data.show_am_pm;
                        show_mins = data.show_mins;
                        if(show_am_pm) {
                          document.getElementById("show-am-pm").classList.add("active");
                        }
                        if(show_mins) {
                          document.getElementById("show-mins").classList.add("active");
                        }

                        // Restore selected timezone if saved
                        if (data.selectedTimezoneId) {
                          selectedTimezoneId = data.selectedTimezoneId;
                        }

                        Clock.face=data.face;

                        if(data.face=="simple"){
                            document.getElementById("simple-clock-button").classList.add("active");
                            document.getElementById("nice-clock-button").classList.remove("active");
                            clock.changeFace("simple");
                        }else{
                            document.getElementById("nice-clock-button").classList.add("active");
                            document.getElementById("simple-clock-button").classList.remove("active");
                            clock.changeFace("nice");
                        }
                        if(data.speakTime){
                            document.getElementById("speak-time-button").classList.add("active");
                            clock.speakTime = true;
                        }
                        if(data.writeDate){
                            document.getElementById("write-date-button").classList.add("active");
                            clock.changeWriteDate(true);
                        }else{
                            document.getElementById("write-date-button").classList.remove("active");
                        }
                        if(data.writeSeconds){
                            document.getElementById("write-seconds-button").classList.add("active");
                            clock.changeWriteSeconds(true);
                        }else{
                            document.getElementById("write-seconds-button").classList.remove("active");
                            clock.changeWriteSeconds(false);
                        }
                        if(data.isSetTimeGame){
                           clock.setTimeGame = true;

                           if(data.isSmiley){
                             clock.isSmiley = true;
                           }
                           clock.handAngles = data.handAngles;
                           clock.timeToBeDisplayed = data.timeToBeDisplayed;

                           document.getElementById("set-timeGame-button").classList.add("active");

                           document.getElementById("write-time-button").classList.add("active");
                           clock.writeTimeInSetTimeGame();
                        }
                        else{
                          if(data.isSetTime){
                            clock.setTime = true;
                            clock.writeDate = false;

                            clock.handAngles = data.handAngles;
                            clock.timeToBeDisplayed = data.timeToBeDisplayed;

                            document.getElementById("set-time-button").classList.add("active");
                            clock.writeTimeInSetTime();
                          }
                          if(data.writeTime){
                              document.getElementById("write-time-button").classList.add("active");
                              clock.changeWriteTime(true);
                          }else{
                              document.getElementById("write-time-button").classList.remove("active");
                          }
                        }
                    }
                });
            }
        });

        //Run tutorial when help button is clicked
        document.getElementById("help-button").addEventListener('click', function(e) {
           tutorial.start();
        });

        var niceImage = new Image();
        niceImage.src = './clock.svg';

        var requestAnimationFrame = window.requestAnimationFrame ||
            window.mozRequestAnimationFrame ||
            window.webkitRequestAnimationFrame ||
            window.msRequestAnimationFrame;
        var show_am_pm = false;
        var show_mins = false;

        // Global time state (saved in Journal)
        var selectedTimezoneId = "local"; // "local" or IANA timezone id
        var restoredTimezoneId = null;

        // Mapping timezone -> localization keys
        var TIMEZONE_LABEL_KEYS = {
            "local": "TimezoneLocal",
            "Etc/UTC": "TimezoneUTC",
            "Asia/Kolkata": "TimezoneAsiaKolkata",
            "Asia/Dubai": "TimezoneAsiaDubai",
            "Asia/Singapore": "TimezoneAsiaSingapore",
            "Asia/Bangkok": "TimezoneAsiaBangkok",
            "Asia/Shanghai": "TimezoneAsiaShanghai",
            "Asia/Hong_Kong": "TimezoneAsiaHongKong",
            "Asia/Seoul": "TimezoneAsiaSeoul",
            "Asia/Tokyo": "TimezoneAsiaTokyo",
            "Europe/London": "TimezoneEuropeLondon",
            "Europe/Paris": "TimezoneEuropeParis",
            "Europe/Rome": "TimezoneEuropeRome",
            "Europe/Berlin": "TimezoneEuropeBerlin",
            "Europe/Madrid": "TimezoneEuropeMadrid",
            "Europe/Moscow": "TimezoneEuropeMoscow",
            "Africa/Cairo": "TimezoneAfricaCairo",
            "Africa/Nairobi": "TimezoneAfricaNairobi",
            "Africa/Johannesburg": "TimezoneAfricaJohannesburg",
            "America/New_York": "TimezoneAmericaNewYork",
            "America/Chicago": "TimezoneAmericaChicago",
            "America/Denver": "TimezoneAmericaDenver",
            "America/Los_Angeles": "TimezoneAmericaLosAngeles",
            "America/Toronto": "TimezoneAmericaToronto",
            "America/Mexico_City": "TimezoneAmericaMexicoCity",
            "America/Sao_Paulo": "TimezoneAmericaSaoPaulo",
            "America/Argentina/Buenos_Aires": "TimezoneAmericaBuenosAires",
            "Australia/Sydney": "TimezoneAustraliaSydney",
            "Australia/Melbourne": "TimezoneAustraliaMelbourne",
            "Pacific/Auckland": "TimezonePacificAuckland"
        };

        function getUtcOffsetMinutes(timezoneId) {
            var now = new Date();
            var localOffset = -now.getTimezoneOffset();

            if (timezoneId === "local") {
                return localOffset;
            }

            var tzString = now.toLocaleString("en-US", { timeZone: timezoneId });
            var tzDate = new Date(tzString);
            var diffToLocal = (tzDate.getTime() - now.getTime()) / 60000;

            return localOffset + diffToLocal;
        }

        function formatUtcOffset(offsetMinutes) {
            var sign = offsetMinutes >= 0 ? "+" : "-";
            var abs = Math.abs(offsetMinutes);
            var hours = Math.floor(abs / 60);
            var mins = abs % 60;

            if (mins === 0) {
                return "UTC" + sign + hours;
            }
            var minsStr = mins < 10 ? "0" + mins : "" + mins;
            return "UTC" + sign + hours + ":" + minsStr;
        }


        function getCurrentDate() {
            if (selectedTimezoneId === "local") {
                return new Date();
            }
            var localeString = new Date().toLocaleString("en-US", { timeZone: selectedTimezoneId });
            return new Date(localeString);
        }

        function getSelectedTimezoneLabel() {
            var key = TIMEZONE_LABEL_KEYS[selectedTimezoneId] || "TimezoneLocal";
            return l10n_s.get(key);
        }


        function Clock() {
            this.face = "simple";

            this.handAngles = {
                'hours': 0,
                'minutes': 0,
                'seconds': 0
            };

            this.initialAngles = {
                'hours': undefined,
                'minutes': undefined,
                'seconds': undefined
            };

            this.colors = {
                'black': "#000000",
                'white': "#FFFFFF",
                'hours': "#005FE4",
                'minutes': "#00B20D",
                'seconds': "#E6000A",
                'yellow' : "#FFFF00"
            };

            this.writeTime = false;
            this.speakTime = false;
            this.lastSpokenMinute = undefined;
            this.handsStoppedTimer = undefined;
            this.writeDate = false;
            this.writeSeconds = true;
            this.setTime = false;
            this.setTimeGame = false;
            this.isDrag = false;
            this.isSmiley = false;
            this.initiateAngles = false;
            this.firstQuad = false;
            this.fourthQuad = false;
            this.setTimeGameAMHour = false;


            // These are calculated on each resize to fill the available space.
            this.size = undefined;
            this.margin = undefined;
            this.radius = undefined;
            this.centerX = undefined;
            this.centerY = undefined;
            this.lineWidthBase = undefined;
            this.handSizes = undefined;
            this.lineWidths = undefined;

            //usec to move clock's hands
            this.selectedHand = undefined;
            this.canvasX = undefined;
            this.canvasY = undefined;
            this.timeToBeDisplayed = {
              'hours': undefined,
              'minutes': undefined,
              'seconds': undefined
            };
            this.ctr = 0;
            this.ctr1 = 0;

            // DOM elements.
            this.textTimeElem = document.getElementById('text-time');
            this.textDateElem = document.getElementById('text-date');
            this.clockCanvasElem = document.getElementById("clock-canvas");
            this.clockContainerElem = this.clockCanvasElem.parentNode;

            this.bgCanvasElem = document.createElement('canvas');
            this.clockContainerElem.insertBefore(this.bgCanvasElem,
                                                 this.clockCanvasElem);

            var that = this;
            window.onresize = function (event) {
                that.updateSizes();
                that.drawBackground();
            };

            // Switch to full screen when the full screen button is pressed
            document.getElementById("fullscreen-button").addEventListener('click', function() {
                document.getElementById("main-toolbar").style.display = "none";
                document.getElementById("canvas").style.top = "0px";
                document.getElementById("unfullscreen-button").style.visibility = "visible";

                //update the size and draw the background
                that.updateSizes();
                that.drawBackground();
              });

            //Return to normal size
            document.getElementById("unfullscreen-button").addEventListener('click', function() {
                document.getElementById("main-toolbar").style.display = "block";
                document.getElementById("canvas").style.top = "55px";
                document.getElementById("unfullscreen-button").style.visibility = "hidden";

                that.updateSizes();
                that.drawBackground();
            });

            document.getElementById("show-am-pm").addEventListener('click', function(e) {
                if(that.face == 'nice'){
                  document.getElementById("show-am-pm").classList.remove("active");
                  show_am_pm = false;
                  return;
                }
                show_am_pm = document.getElementById("show-am-pm").classList.contains("active");
                if(!show_am_pm) {
                  document.getElementById("show-am-pm").classList.add("active");
                }
                else {
                  document.getElementById("show-am-pm").classList.remove("active");
                }
                show_am_pm = document.getElementById("show-am-pm").classList.contains("active");
                that.drawBackground();
                that.writeTimeInSetTime();
            });

            document.getElementById("show-mins").addEventListener('click', function(e) {
                if(that.face == 'nice'){
                  document.getElementById("show-mins").classList.remove("active");
                  show_mins = false;
                  return;
                }
                show_mins = document.getElementById("show-mins").classList.contains("active");
                if(!show_mins) {
                  document.getElementById("show-mins").classList.add("active");
                }
                else {
                  document.getElementById("show-mins").classList.remove("active");
                }
                show_mins = document.getElementById("show-mins").classList.contains("active");
                that.drawBackground();
            });
            
            var globalTimeButton = document.getElementById("global-time-button");
            if (globalTimeButton) {
                var globalTimePalette = new palette.Palette(globalTimeButton);
                globalTimeButton.addEventListener("click", function () {
                    refreshActiveCityHighlight();
                });

                var paletteContent = document.createElement("div");
                paletteContent.className = "global-time-palette";

                var title = document.createElement("div");
                title.className = "global-time-title";
                title.textContent = l10n_s.get("ChooseLocation");
                paletteContent.appendChild(title);

                // container for items
                var list = document.createElement("div");
                list.className = "global-time-list";

                (function () {
                    var localItem = document.createElement("div");
                    localItem.className = "global-time-item";
                    localItem.setAttribute("data-timezone-id", "local");
                    localItem.textContent = l10n_s.get(TIMEZONE_LABEL_KEYS["local"]);

                    localItem.addEventListener("click", function () {
                        selectedTimezoneId = "local";
                        refreshActiveCityHighlight();
                        globalTimePalette.popDown();
                    });
                    list.appendChild(localItem);
                })();

                var GROUPED_TIMEZONES = [
                    "Etc/UTC",
                    "Asia/Kolkata",
                    "Asia/Dubai",
                    "Asia/Singapore",
                    "Asia/Bangkok",
                    "Asia/Shanghai",
                    "Asia/Hong_Kong",
                    "Asia/Seoul",
                    "Asia/Tokyo",
                    "Europe/London",
                    "Europe/Paris",
                    "Europe/Rome",
                    "Europe/Berlin",
                    "Europe/Madrid",
                    "Europe/Moscow",
                    "Africa/Cairo",
                    "Africa/Nairobi",
                    "Africa/Johannesburg",
                    "America/New_York",
                    "America/Chicago",
                    "America/Denver",
                    "America/Los_Angeles",
                    "America/Toronto",
                    "America/Mexico_City",
                    "America/Sao_Paulo",
                    "America/Argentina/Buenos_Aires",
                    "Australia/Sydney",
                    "Australia/Melbourne",
                    "Pacific/Auckland"
                ];

                var groupsByOffset = {};
                for (var gi = 0; gi < GROUPED_TIMEZONES.length; gi++) {
                    var tzId = GROUPED_TIMEZONES[gi];
                    var offset = Math.round(getUtcOffsetMinutes(tzId));
                    var key = offset.toString();
                    if (!groupsByOffset[key]) {
                        groupsByOffset[key] = [];
                    }
                    groupsByOffset[key].push(tzId);
                }

                var offsets = Object.keys(groupsByOffset).map(function (k) {
                    return parseInt(k, 10);
                }).sort(function (a, b) {
                    return a - b;
                });

                function refreshActiveCityHighlight() {
                    var items = list.querySelectorAll(".global-time-item");
                    for (var j = 0; j < items.length; j++) {
                        items[j].classList.remove("active");
                    }
                    var cities = list.querySelectorAll(".global-time-city");
                    var activeRow = null;
                    for (var i = 0; i < cities.length; i++) {
                        var span = cities[i];
                        if (span.getAttribute("data-timezone-id") === selectedTimezoneId) {
                            span.classList.add("active");
                            activeRow = span.parentNode;
                        } else {
                            span.classList.remove("active");
                        }
                    }

                    // Special case: local time row
                    if (selectedTimezoneId === "local") {
                        var localLine = list.querySelector('.global-time-item[data-timezone-id="local"]');
                        if (localLine) {
                            activeRow = localLine;
                        }
                    }

                    if (activeRow) {
                        activeRow.classList.add("active");
                    }
                }

                function syncCycleIndexWithSelectedTimezone() {
                    var rows = list.querySelectorAll(".global-time-item[data-cycle-index]");
                    for (var r = 0; r < rows.length; r++) {
                        var cities = rows[r].querySelectorAll(".global-time-city");
                        for (var i = 0; i < cities.length; i++) {
                            if (cities[i].getAttribute("data-timezone-id") === selectedTimezoneId) {
                                rows[r].setAttribute("data-cycle-index", i);
                                return;
                            }
                        }
                    }
                }

                for (var oi = 0; oi < offsets.length; oi++) {
                    var offsetMinutes = offsets[oi];
                    var tzIds = groupsByOffset[offsetMinutes.toString()];
                    if (!tzIds || tzIds.length === 0) {
                        continue;
                    }

                    var groupDiv = document.createElement("div");
                    groupDiv.className = "global-time-item";
                    groupDiv.setAttribute("data-cycle-index", "0");

                    groupDiv.addEventListener("click", function () {
                      var cities = this.querySelectorAll(".global-time-city");
                      if (!cities.length) return;

                      var index = parseInt(this.getAttribute("data-cycle-index"), 10) || 0;

                      // Cycle through cities
                      selectedTimezoneId = cities[index].getAttribute("data-timezone-id");

                      index++;
                      if (index >= cities.length) index = 0;

                      this.setAttribute("data-cycle-index", index);

                      refreshActiveCityHighlight();
                      globalTimePalette.popDown();
                    });


                    var offsetSpan = document.createElement("span");
                    offsetSpan.className = "global-time-offset";
                    offsetSpan.textContent = formatUtcOffset(offsetMinutes) + ":";
                    groupDiv.appendChild(offsetSpan);
                    for (var ci = 0; ci < tzIds.length; ci++) {
                        (function (tzIdInner, index, total) {

                            var citySpan = document.createElement("span");
                            citySpan.className = "global-time-city";
                            citySpan.setAttribute("data-timezone-id", tzIdInner);
                            citySpan.textContent = l10n_s.get(TIMEZONE_LABEL_KEYS[tzIdInner]);

                            if (tzIdInner === selectedTimezoneId) {
                                citySpan.classList.add("active");
                            }

                            citySpan.addEventListener("click", function (event) {
                                // Don't let the city pick directly, just use the row cycling
                                event.preventDefault();
                                // Trigger the same behavior as clicking the line
                                groupDiv.click();
                            });

                            groupDiv.appendChild(citySpan);
                            if (index < total - 1) {
                                groupDiv.appendChild(document.createTextNode(", "));
                            }

                        })(tzIds[ci], ci, tzIds.length);
                    }


                    list.appendChild(groupDiv);
                }

                paletteContent.appendChild(list);
                globalTimePalette.setContent([paletteContent]);
                syncCycleIndexWithSelectedTimezone();
                refreshActiveCityHighlight();
            }

            var date = getCurrentDate();
            var hours = date.getHours();
            if (hours < 12) {
              this.toggleAMPM = true;
            } else {
              this.toggleAMPM = false;
            }
        }

        function setTranslatedStrings() {
            document.getElementById("simple-clock-button").title = l10n_s.get("SimpleClock");
            document.getElementById("nice-clock-button").title = l10n_s.get("NiceClock");
            document.getElementById("write-time-button").title = l10n_s.get("WriteTime");
            document.getElementById("speak-time-button").title = l10n_s.get("TalkingClock");
            document.getElementById("write-date-button").title = l10n_s.get("WriteDate");
            document.getElementById("write-seconds-button").title = l10n_s.get("WriteSeconds");
            document.getElementById("set-time-button").title = l10n_s.get("SetTime");
            document.getElementById("set-timeGame-button").title = l10n_s.get("SetTimeGame");
            document.getElementById("text-time").innerHTML = l10n_s.get("WhatTime");
            document.getElementById("show-am-pm").title = l10n_s.get("ShowAmPmTitle");
            document.getElementById("show-mins").title = l10n_s.get("ShowMinsTitle");

            var globalTimeBtn = document.getElementById("global-time-button");
            if (globalTimeBtn) {
                globalTimeBtn.title = l10n_s.get("GlobalTime");
            }
        }

        Clock.prototype.start = function (face) {
            this.updateSizes();
            this.drawBackground();
            this.update();
            if(this.setTime || this.setTimeGame){
              this.moveHandsInSetTime();
            }
            else{
              this.drawHands();
            }

            this.previousTime = Date.now();
            this.tick();
        }

        Clock.prototype.tick = function () {
            var currentTime = Date.now();

            //if set time mode not activated i.e. normal mode
            if(!this.setTime && !this.setTimeGame){
              // Update each second (1000 miliseconds).
              if ((currentTime - this.previousTime) > 1000) {
                  this.previousTime = currentTime;
                  this.update();
                  this.drawHands();
                  if (/Android/i.test(navigator.userAgent) && document.location.protocol.substr(0,4) != "http") {
                      // HACK: Force redraw on Android
                      this.clockCanvasElem.style.display='none';
                      this.clockCanvasElem.offsetHeight;
                      this.clockCanvasElem.style.display='block';
                  }
              }
            }
            else{
              this.moveHandsInSetTime();
            }
            requestAnimationFrame(this.tick.bind(this));
        }

        Clock.prototype.changeFace = function (face) {
            this.face = face;
            this.drawBackground();
        }

        Clock.prototype.changeWriteTime = function (writeTime) {
            this.writeTime = writeTime;           
            if (this.setTime || this.setTimeGame) {
                this.writeTimeInSetTime();
            } else {
                this.update();  
            }
            this.updateSizes();
            this.drawBackground();
        }

        // Say the time aloud with the meSpeak voices of the Speak activity
        var SPEAK_VOICES = ["ca", "cs", "de", "el", "en", "eo", "es", "fi", "fr", "hu", "it", "kn", "la", "lv", "nl", "pl", "pt", "ro", "sk", "sv", "tr", "zh"];
        var SPEAK_DELAY_AFTER_MOVE = 1500;
        var speakConfigLoaded = false;
        var speakVoice = null;

        Clock.prototype.sayTime = function (hours, minutes) {
            if (typeof meSpeak === "undefined") {
                return;
            }
            var key = "SayTime";
            if (minutes == 0) {
                key = "SayTimeOClock";
            } else if (minutes < 10) {
                key = "SayTimeSmallMinutes";
            }
            var text = l10n_s.get(key, { hours: hours, minutes: minutes });

            var language = (typeof currentenv !== "undefined" && currentenv && currentenv.user && currentenv.user.language) || navigator.language || "en";
            language = language.substr(0, 2).toLowerCase();
            if (SPEAK_VOICES.indexOf(language) == -1) {
                language = "en";
            }

            if (!speakConfigLoaded) {
                speakConfigLoaded = true;
                meSpeak.loadConfig("../Speak.activity/mespeak_config.json");
            }
            meSpeak.stop();
            var speakWhenReady = function (tries) {
                // Config is loaded asynchronously with no callback
                if (!meSpeak.isConfigLoaded()) {
                    if (tries < 50) {
                        setTimeout(function () { speakWhenReady(tries + 1); }, 100);
                    }
                    return;
                }
                meSpeak.speak(text);
            };
            if (speakVoice == language) {
                speakWhenReady(0);
                return;
            }
            meSpeak.loadVoice("../Speak.activity/voices/" + language + ".json", function (success) {
                if (success) {
                    speakVoice = language;
                    speakWhenReady(0);
                }
            });
        }

        Clock.prototype.changeSpeakTime = function (speakTime) {
            this.speakTime = speakTime;
            this.lastSpokenMinute = undefined;
            clearTimeout(this.handsStoppedTimer);
            if (!speakTime) {
                if (typeof meSpeak !== "undefined") {
                    meSpeak.stop();
                }
                return;
            }
            if (this.setTime || this.setTimeGame) {
                // Say the time shown by the hands, or the time to set in the game
                if (this.setTime) {
                    this.writeTimeInSetTime();
                }
                var hours = this.timeToBeDisplayed['hours'];
                if (hours !== undefined) {
                    this.sayTime(hours, this.timeToBeDisplayed['minutes']);
                }
            } else {
                this.update();
            }
        }

        // In Set Time mode, say the time once the user stops moving the hands
        Clock.prototype.sayTimeWhenHandsStop = function () {
            var that = this;
            clearTimeout(this.handsStoppedTimer);
            this.handsStoppedTimer = setTimeout(function () {
                if (that.speakTime && that.setTime) {
                    that.writeTimeInSetTime();
                    that.sayTime(that.timeToBeDisplayed['hours'], that.timeToBeDisplayed['minutes']);
                }
            }, SPEAK_DELAY_AFTER_MOVE);
        }

        Clock.prototype.changeWriteDate = function (writeDate) {
            this.writeDate = writeDate;

            if (writeDate) {
                this.textDateElem.style.display = "block";
            } else {
                this.textDateElem.style.display = "none";
            }

            this.updateSizes();
            var date = getCurrentDate();
            this.displayDate(date);
            this.drawBackground();
        }

        Clock.prototype.changeWriteSeconds = function (writeSeconds) {
            this.writeSeconds = writeSeconds;

            this.changeWriteTime(this.writeTime);
            this.updateSizes();
            var date = getCurrentDate();
            this.displayDate(date);
            this.drawBackground();
        }

        Clock.prototype.updateSizes = function () {
            var toolbarElem = document.getElementById("main-toolbar");
            var textContainerElem = document.getElementById("text-container");

            var height = window.innerHeight - (textContainerElem.offsetHeight +
                toolbarElem.offsetHeight) - 1;

            this.size = Math.min(window.innerWidth, height);

            this.clockCanvasElem.width = this.size;
            this.clockCanvasElem.height = this.size;

            this.bgCanvasElem.width = this.size;
            this.bgCanvasElem.height = this.size;

            this.clockContainerElem.style.width = this.size + "px";
            this.clockContainerElem.style.height = this.size + "px";

            this.clockCanvasElem.style.width = (this.size + 4) + "px";

            this.margin = this.size * 0.02;
            this.radius = (this.size - (2 * this.margin)) / 2;

            this.centerX = this.radius + this.margin;
            this.centerY = this.radius + this.margin;
            this.lineWidthBase = this.radius / 150;

            this.handSizes = {
                'hours': this.radius * 0.5,
                'minutes': this.radius * 0.6,
                'seconds': this.radius * 0.7
            };

            this.lineWidths = {
                'hours': this.lineWidthBase * 9,
                'minutes': this.lineWidthBase * 6,
                'seconds': this.lineWidthBase * 4
            };
        }

        // Update text and hand angles using the current time.
        Clock.prototype.update = function () {
            var date = getCurrentDate();
            var hours = date.getHours();
            var minutes = date.getMinutes();
            var seconds = date.getSeconds();

            var displayHours;
            if (show_am_pm) {
                displayHours = hours;
            } else if (hours == 0) {
                displayHours = hours + 12;
            } else if (hours <= 12) {
                displayHours = hours;
            } else {
                displayHours = hours - 12;
            }

            var offsetMinutes = getUtcOffsetMinutes(selectedTimezoneId);
            var offsetLabel = formatUtcOffset(Math.round(offsetMinutes));

            var labelKey;
            if (selectedTimezoneId === "local") {
                labelKey = "TimezoneLocal";
            } else {
                labelKey = TIMEZONE_LABEL_KEYS[selectedTimezoneId] || "TimezoneLocal";
            }

            var labelText = l10n_s.get(labelKey);

            // Fallback if localization not ready or returns the key itself
            if (!labelText || labelText === labelKey) {
                if (selectedTimezoneId === "local") {
                    labelText = "Local time";
                } else {
                    labelText = selectedTimezoneId;
                }
            }

            var suffix = "";
            if (selectedTimezoneId !== "local") {
              suffix = labelText + " (" + offsetLabel + ")";
            }

            // Show digits only when writeTime=true, but ALWAYS show suffix
            this.displayTime(
                this.writeTime ? displayHours : "",
                this.writeTime ? minutes : "",
                (this.writeTime && this.writeSeconds) ? seconds : "",
                suffix
            );

            this.displayDate(date);

            if (this.speakTime && minutes !== this.lastSpokenMinute) {
                this.lastSpokenMinute = minutes;
                this.sayTime(displayHours, minutes);
            }

            this.handAngles.hours = Math.PI / 6 * (hours % 12) + Math.PI / 360 * minutes;
            this.handAngles.minutes = Math.PI / 30 * minutes + Math.PI / 1800 * seconds;
            this.handAngles.seconds = Math.PI / 30 * seconds;
            this.drawBackground();
        }

        Clock.prototype.displayTime = function (hours, minutes, seconds, txt) {
            if (!txt) { txt = ""; }
            var zeroFill = function (number) {
                if (number === undefined || number === "") {
                    return "";
                }
                return ('00' + number).substr(-2);
            };

            var wasHidden =
                (this.textTimeElem.style.display === "" ||
                this.textTimeElem.style.display === "none");

            var template =
                '<span style="color: {{ colors.hours }}">{{ hours }}' +
                '</span>' +
                ':<span style="color: {{ colors.minutes }}">{{ minutes }}' +
                '</span>' +
                (this.writeSeconds ? ':<span style="color: {{ colors.seconds }}">{{ seconds }}</span>' : '');

            var suffixHtml = '';
            if (txt) {
                suffixHtml =
                    '<span style="color: {{ colors.yellow }}">' +
                    ' ' + txt +
                    '</span>';
            }

            if (this.writeTime && (hours !== "" || minutes !== "")) {
                var templateData = {
                    'colors': this.colors,
                    'hours': zeroFill(hours),
                    'minutes': zeroFill(minutes),
                    'seconds': zeroFill(seconds)
                };
                this.textTimeElem.innerHTML =
                    mustache.render(template, templateData) +
                    mustache.render(suffixHtml, templateData);
                this.textTimeElem.style.display = "block";
            } else if (txt) {
                this.textTimeElem.innerHTML =
                    mustache.render(suffixHtml, { colors: this.colors });
                this.textTimeElem.style.display = "block";
            } else {
                this.textTimeElem.innerHTML = "";
                this.textTimeElem.style.display = "none";
            }

            var isHidden =
                (this.textTimeElem.style.display === "" ||
                this.textTimeElem.style.display === "none");

            if ((txt && wasHidden && !isHidden) || (!txt && !wasHidden && isHidden)) {
                this.updateSizes();
                this.drawBackground();
            }
        };

        Clock.prototype.displayDate = function (date) {
          if (this.writeDate) {
              var momentDate = moment(date);
              this.textDateElem.innerHTML = momentDate.format('LLLL').replace(momentDate.format('LT'), '');
          }
        }

        Clock.prototype.drawBackground = function () {
            if (this.face == "simple") {
              var x = 0;
              if(show_mins) {
                x = 48;
              }
              this.drawSimpleBackground(x);
              this.drawNumbers(x);
            }
            else {
                document.getElementById("show-am-pm").classList.remove("active");
                document.getElementById("show-mins").classList.remove("active");
                show_am_pm = false;
                show_mins = false;
                this.drawNiceBackground();
            }
            if(this.setTimeGame || this.setTimeGame){
              this.moveHandsInSetTime();
            }
            else{
               this.drawHands();
            }
        }

        // Draw the background of the simple clock.
        //
        // The simple clock background is a white disk, with hours and
        // minutes ticks, and the hour numbers.
        Clock.prototype.drawSimpleBackground = function (x) {
            var ctx = this.bgCanvasElem.getContext('2d');

            ctx.clearRect(0, 0, this.size, this.size);

            // Simple clock background
            var lineWidthBackground = this.lineWidthBase * 4;
            ctx.lineCap = 'round';
            ctx.lineWidth = lineWidthBackground;
            var date = getCurrentDate();
            var hours = date.getHours();
            if (show_am_pm){
              if (this.setTime){
                if (this.toggleAMPM){
                  ctx.strokeStyle = this.colors.black;
                  ctx.fillStyle = this.colors.white;
                } else {
                  ctx.strokeStyle = this.colors.white;
                  ctx.fillStyle = this.colors.black;
                }
              } else if (this.setTimeGame) {
                if (this.setTimeGameAMHour) {
                  ctx.strokeStyle = this.colors.black;
                  ctx.fillStyle = this.colors.white;
                } else {
                  ctx.strokeStyle = this.colors.white;
                  ctx.fillStyle = this.colors.black;
                }
              } else {
                if (hours < 12) {
                  ctx.strokeStyle = this.colors.black;
                  ctx.fillStyle = this.colors.white;
                } else {
                  ctx.strokeStyle = this.colors.white;
                  ctx.fillStyle = this.colors.black;
                }
              }
            } else {
              ctx.strokeStyle = this.colors.black;
              ctx.fillStyle = this.colors.white;
            }
            
            ctx.beginPath();
            ctx.arc(this.centerX, this.centerY,
                    this.radius - lineWidthBackground - x, 0, 2 * Math.PI);
            ctx.fill();
            ctx.stroke();

            // Clock ticks
            for (var i = 0; i < 60; i++) {
                var inset;
                if (i % 15 === 0) {
                    inset = 0.15 * this.radius;
                    ctx.lineWidth = this.lineWidthBase * 7;
                }
                else if (i % 5 === 0) {
                    inset = 0.12 * this.radius;
                    ctx.lineWidth = this.lineWidthBase * 5;
                }
                else {
                    inset = 0.08 * this.radius;
                    ctx.lineWidth = this.lineWidthBase * 4;
                }

                ctx.lineCap = 'round';
                ctx.beginPath();

                var cos = Math.cos(i * Math.PI / 30);
                var sin = Math.sin(i * Math.PI / 30);
                ctx.save();
                ctx.translate(this.margin+x, this.margin+x);
                ctx.moveTo(
                    this.radius-x + (this.radius-x - inset) * cos,
                    this.radius-x + (this.radius-x - inset) * sin);
                ctx.lineTo(
                    this.radius-x + (this.radius-x - ctx.lineWidth) * cos,
                    this.radius-x + (this.radius-x - ctx.lineWidth) * sin);
                ctx.stroke();
                ctx.restore();
            }
        }

        Clock.prototype.drawNiceBackground = function () {
            var ctx = this.bgCanvasElem.getContext('2d');

            ctx.clearRect(0, 0,
                              this.size, this.size);
            ctx.drawImage(niceImage, this.margin, this.margin,
                              this.radius * 2, this.radius * 2);
        }

        Clock.prototype.draw_Numbers = function (ctx, x, fontFactor, ratioFactor, hand) {
          var fontSize = fontFactor * this.radius / 160;
          ctx.font = ((hand == 'hour_pm') ? "" : "bold ") + fontSize + "px sans-serif";
          var minute = 5;
          for (var i = 0; i < 12; i++) {
            var cos = Math.cos((i - 2) * Math.PI / 6);
            var sin = Math.sin((i - 2) * Math.PI / 6);
            var text;
            if(hand == 'minute') {
              text = minute;
              minute = minute + 5;
            }
            else if(hand == 'hour_am'){
              text = i+1;
            }
            else if(hand == 'hour_pm') {
              text = i+13;
            }
            var textWidth = ctx.measureText(text).width;
            ctx.save();
            ctx.translate(this.centerX - textWidth / 2, this.centerY);
            this.radius = this.radius - x;
            ctx.translate(this.radius * ratioFactor * cos,
                          this.radius * ratioFactor * sin);
            this.radius = this.radius + x;
            ctx.fillText(text, 0, 0);
            ctx.restore();
          }
        }

        // Draw the numbers of the hours.
        Clock.prototype.drawNumbers = function (x) {
            var ctx = this.bgCanvasElem.getContext('2d');
            ctx.textBaseline = 'middle';
            if(show_mins) {
              ctx.fillStyle = this.colors.minutes;
              fontFactor = 20;
              ratioFactor = 1.1;
              this.draw_Numbers(ctx, x, fontFactor, ratioFactor, 'minute');
            }
            ctx.fillStyle = this.colors.hours;
            if(show_am_pm) {
              fontFactor = 10;
              ratioFactor = 0.5;
              this.draw_Numbers(ctx, x, fontFactor, ratioFactor, 'hour_pm');
            }
            fontFactor = 30;
            ratioFactor = 0.7;
            this.draw_Numbers(ctx, x, fontFactor, ratioFactor, 'hour_am');
        }

        // Draw the hands of the analog clocks.
        Clock.prototype.drawHands = function () {
            var ctx = this.clockCanvasElem.getContext("2d");

            // Clear canvas first.
            ctx.clearRect(this.margin, this.margin, this.radius * 2,
                          this.radius * 2);

            var handNames = this.writeSeconds ? ['hours', 'minutes', 'seconds'] : ['hours', 'minutes'];
            for (var i = 0; i < handNames.length; i++) {
                var name = handNames[i];
                ctx.lineCap = 'round';
                ctx.lineWidth = this.lineWidths[name];
                ctx.strokeStyle = this.colors[name];
                ctx.beginPath();
                ctx.arc(this.centerX, this.centerY, ctx.lineWidth * 0.6, 0,
                        2 * Math.PI);
                ctx.moveTo(this.centerX, this.centerY);
                ctx.lineTo(
                    this.centerX + this.handSizes[name] *
                        Math.sin(this.handAngles[name]),
                    this.centerY - this.handSizes[name] *
                        Math.cos(this.handAngles[name]));
                ctx.stroke();
            }
        }

        // Draw the hands of the analog clocks in set time mode.
        Clock.prototype.drawHandsInSetTime = function () {
            var ctx = this.clockCanvasElem.getContext("2d");

            // Clear canvas first.
            ctx.clearRect(this.margin, this.margin, this.radius * 2,
                          this.radius * 2);
                          this.drawSmiley();
            var handNames = this.writeSeconds ? ['hours', 'minutes', 'seconds'] : ['hours', 'minutes'];
            // tempPos is used to position circle on each hand in set time mode
            var tempPos = [0.400,0.607,0.8125];

            for (var i = 0; i < handNames.length; i++) {
                var name = handNames[i];
                ctx.lineCap = 'round';
                ctx.lineWidth = this.lineWidths[name];
                ctx.strokeStyle = this.colors[name];

                ctx.beginPath();
                ctx.arc(this.centerX, this.centerY, ctx.lineWidth * 0.6, 0,
                        2 * Math.PI);
                ctx.moveTo(this.centerX, this.centerY);
                var angle = this.handAngles[name];

                var tempRadius = this.radius * 0.08;
                var tempX = this.centerX + this.handSizes[name] * tempPos[i] * Math.sin(angle);
                var tempY = this.centerY - this.handSizes[name] * tempPos[i] * Math.cos(angle);

                ctx.lineTo(
                    this.centerX + ((this.handSizes[name] * tempPos[i]) - tempRadius) *
                        Math.sin(angle),
                    this.centerY - ((this.handSizes[name] * tempPos[i]) - tempRadius ) *
                        Math.cos(angle));

                ctx.stroke();
                ctx.beginPath();
                ctx.arc(tempX, tempY, tempRadius, 0, 2 * Math.PI);

                ctx.moveTo(
                    this.centerX + ((this.handSizes[name] * tempPos[i]) + tempRadius) *
                        Math.sin(angle),
                    this.centerY - ((this.handSizes[name] * tempPos[i]) + tempRadius) *
                        Math.cos(angle));

                ctx.lineTo(
                    this.centerX + this.handSizes[name] *
                        Math.sin(angle),
                    this.centerY - this.handSizes[name] *
                        Math.cos(angle));
                ctx.stroke();

            }
        }

        //to claculate angles for hands in set-time and set-time-game modes
        Clock.prototype.moveHandsInSetTime = function () {

          if(this.isDrag){
            var px = this.canvasX;
            var py = this.canvasY;
            var deltaY = Math.abs(py - this.centerY);
            var deltaX = Math.abs(px - this.centerX)
            var theta = Math.atan2(deltaY, deltaX);
            var newAngle = undefined;

            if(py <= this.centerY){
              if(px >= this.centerX){
                newAngle = Math.PI / 2 - theta;
                this.firstQuad = true;
                if (this.fourthQuad == true){
                  if (this.selectedHand == 'hours'){
                    this.toggleAMPM = !this.toggleAMPM;
                    this.fourthQuad = false;
                  } else if ((this.selectedHand == 'minutes'&& this.timeToBeDisplayed['hours']==11 && this.timeToBeDisplayed['minutes']>55)||(this.selectedHand == 'minutes'&& this.timeToBeDisplayed['hours']==23 && this.timeToBeDisplayed['minutes']>55) ){
                    this.toggleAMPM = !this.toggleAMPM;
                    this.fourthQuad = false;
                  } else if ((this.selectedHand == 'seconds' && this.timeToBeDisplayed['hours']==11 && this.timeToBeDisplayed['minutes']>=59 && this.timeToBeDisplayed['seconds']>55)||(this.selectedHand == 'seconds' && this.timeToBeDisplayed['hours']==23 && this.timeToBeDisplayed['minutes']>=59 && this.timeToBeDisplayed['seconds']>55)){
                    this.toggleAMPM = !this.toggleAMPM;                   
                    this.fourthQuad = false;                     
                  }
                }
              }
              else{
                newAngle = 3 * Math.PI / 2 + theta;
                this.fourthQuad = true;
                if (this.firstQuad == true){
                  if (this.selectedHand == 'hours'){
                    this.toggleAMPM = !this.toggleAMPM;
                    this.firstQuad = false;
                  } else if ((this.selectedHand == 'minutes'&& this.timeToBeDisplayed['hours']==12 && this.timeToBeDisplayed['minutes']<5)||(this.selectedHand == 'minutes'&& this.timeToBeDisplayed['hours']==0 && this.timeToBeDisplayed['minutes']<5)){
                    this.toggleAMPM = !this.toggleAMPM;
                    this.firstQuad = false;
                  } else if ((this.selectedHand == 'seconds' && this.timeToBeDisplayed['hours']==12 && this.timeToBeDisplayed['minutes']<1 && this.timeToBeDisplayed['seconds']<5)||(this.selectedHand == 'seconds' && this.timeToBeDisplayed['hours']==0 && this.timeToBeDisplayed['minutes']<1 && this.timeToBeDisplayed['seconds']<5)){
                    this.toggleAMPM = !this.toggleAMPM;
                    this.firstQuad = false;
                  }
               
              }
              }
            }
            else{
              if(px >= this.centerX){
                newAngle = Math.PI / 2 + theta;
                this.firstQuad = false;
                this.fourthQuad = false;
              }
              else{
                newAngle = 3 * Math.PI / 2 - theta;
                this.firstQuad = false;
                this.fourthQuad = false;
              }
            }

            if(this.initiateAngles){
              for (var prop in this.handAngles) {
                  this.initialAngles[prop] = this.handAngles[prop];
              }
              this.initiateAngles = false;
            }

            //to make angles of one hands dependent on each other.
            if(this.selectedHand == 'hours'){
              this.handAngles['hours'] = Math.floor(newAngle / Math.PI * 6) * Math.PI/6 + Math.floor(this.handAngles['minutes'] / Math.PI * 30) * Math.PI / 360;
            }
            else if (this.selectedHand == 'minutes') {

              var prev = Math.floor(this.handAngles['minutes'] / Math.PI *30) ;
              this.handAngles['minutes'] = Math.floor(newAngle / Math.PI * 30) * Math.PI / 30 + Math.floor(this.handAngles['seconds'] / Math.PI *30) * Math.PI / 1800;
              var next = Math.floor(this.handAngles['minutes'] / Math.PI *30);

              if (45<prev && prev<=59 && 0<=next && next<15) {
                this.ctr++;
              }
              else if (15>prev && prev>=0 && 59<=next && next>=45) {
                this.ctr--;
              }

              var toset = (Math.floor(this.initialAngles['hours'] / Math.PI * 6) + this.ctr ) * Math.PI/6 + Math.floor(this.handAngles['minutes'] / Math.PI * 30) * Math.PI / 360;
              if (toset < 0) {
                this.handAngles['hours'] = 2*Math.PI + toset;
                this.initialAngles['hours'] = 2*Math.PI + toset;
                this.ctr = 0;
              }
              else {
                this.handAngles['hours'] = toset;
              }
            }
            else{

              var prev = Math.floor(this.handAngles['seconds'] / Math.PI *30);
              this.handAngles['seconds'] =  Math.floor(newAngle / Math.PI * 30) * Math.PI / 30;
              var next = Math.floor(this.handAngles['seconds'] / Math.PI *30);

              if (45<prev && prev<=59 && 0<=next && next<15) {
                this.ctr++;
              }
              else if (15>prev && prev>=0 && 59<=next && next>=45) {
                this.ctr--;
              }

              prev = Math.floor(this.handAngles['minutes'] / Math.PI *30) ;

              var tmp = Math.floor(this.handAngles['seconds'] / Math.PI *30) * Math.PI / 1800;
              if(tmp == 0){
                tmp = Math.PI / 1800;
              }
              var toset = (Math.floor(this.initialAngles['minutes'] / Math.PI * 30 + this.ctr) * Math.PI / 30 + tmp)%(2*Math.PI);
              if(toset < 0){
                this.handAngles['minutes'] = 2*Math.PI + toset;
                this.initialAngles['minutes'] = 2*Math.PI + toset;
                this.ctr = 0;
              }
              else {
                this.handAngles['minutes'] = toset;
              }
              next = Math.floor(this.handAngles['minutes'] / Math.PI *30);

              if (45<prev && prev<=59 && 0<=next && next<15) {
                this.ctr1++;
              }
              else if (15>prev && prev>=0 && 59<=next && next>=45) {
                this.ctr1--;
              }

              toset = (Math.floor(this.initialAngles['hours'] / Math.PI * 6 + this.ctr1) * Math.PI/6 + Math.floor((this.handAngles['minutes'] % (2*Math.PI)) / Math.PI * 30) * Math.PI / 360);
              if(toset < 0){
                this.handAngles['hours'] = 2*Math.PI + toset;
                this.initialAngles['hours'] = 2*Math.PI + toset;
                this.ctr1 = 0;
              }
              else {
                this.handAngles['hours'] = toset;
              }
            }
          }
          this.drawHandsInSetTime();
        }

        //to write time in set time mode
        Clock.prototype.writeTimeInSetTime = function () {
         var tmp;
         this.timeToBeDisplayed['seconds'] = Math.floor(Number.parseFloat(this.handAngles['seconds'] * 30 / Math.PI).toFixed(5)) ;
         this.timeToBeDisplayed['minutes'] = Math.floor(Number.parseFloat((this.handAngles['minutes'] % (2*Math.PI)) * 30 / Math.PI).toFixed(5))%60;
         tmp = Math.floor(Number.parseFloat((this.handAngles['hours'] % (2*Math.PI)) * 6 / Math.PI).toFixed(5));
          if (show_am_pm){
             this.timeToBeDisplayed['hours'] = tmp != 0 ? tmp : 0;
            } else {
            this.timeToBeDisplayed['hours'] = tmp != 0 ? tmp : 12;
          }
          if (show_am_pm && !this.toggleAMPM){
            if (this.timeToBeDisplayed['hours']!=12){
              this.timeToBeDisplayed['hours']+=12;
            }
          }

          this.displayTime(this.timeToBeDisplayed['hours'], this.timeToBeDisplayed['minutes'], this.timeToBeDisplayed['seconds']);

          this.updateSizes();
          this.drawBackground();
        }

        //to write time in setTimeGame mode
        Clock.prototype.writeTimeInSetTimeGame = function () {
          this.writeTime = true;
          this.textTimeElem.style.display = "block";


          if(this.timeToBeDisplayed['hours']==undefined){
             if (show_am_pm){
               this.timeToBeDisplayed['hours'] = Math.floor(Math.random() * 24);
               if (this.timeToBeDisplayed['hours']<12){
                  this.setTimeGameAMHour = true;
               } else {
                  this.setTimeGameAMHour = false;
               }
             } else {
               this.timeToBeDisplayed['hours'] = Math.floor(Math.random() * 12) + 1;
             }
             this.timeToBeDisplayed['minutes'] = Math.floor(Math.random() * 60);
             this.timeToBeDisplayed['seconds'] = this.writeSeconds ? Math.floor(Math.random() * 60) : 0;
           }
          var txt = "??";
          this.displayTime(this.timeToBeDisplayed['hours'], this.timeToBeDisplayed['minutes'], this.timeToBeDisplayed['seconds'], txt);

          this.updateSizes();
          this.drawBackground();
        }

        //to draw smiley on the clock
        Clock.prototype.drawSmiley = function () {
          if(this.isSmiley){
            var ctx = this.clockCanvasElem.getContext("2d");

            ctx.lineCap = 'round';
            ctx.lineWidth = this.lineWidthBase * 10;
            ctx.strokeStyle = this.colors['yellow'];
            ctx.beginPath();
            ctx.arc(this.centerX, this.centerY, this.radius * 0.5, 0,  Math.PI);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(this.centerX - this.radius * 0.3 , this.centerY - this.radius * 0.3, 25, 0,  2 * Math.PI);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(this.centerX + this.radius * 0.3 , this.centerY - this.radius * 0.3, 25, 0,  2 * Math.PI);
            ctx.stroke();
          }
        }


        // Create the clock.

        var clock = new Clock();
        if (restoredTimezoneId) {
            selectedTimezoneId = restoredTimezoneId;
        }
        clock.start();

        // UI controls.

        var simpleClockButton = document.getElementById("simple-clock-button");
        simpleClockButton.onclick = function () {
            clock.changeFace("simple");
        };

        var niceClockButton = document.getElementById("nice-clock-button");
        niceClockButton.onclick = function () {
            clock.changeFace("nice");
        };

        var simpleNiceRadio = new radioButtonsGroup.RadioButtonsGroup(
        [simpleClockButton, niceClockButton]);


        var writeTimeButton = document.getElementById("write-time-button");
        writeTimeButton.onclick = function () {
            if(!clock.setTimeGame){
              this.classList.toggle('active');
              var active = this.classList.contains('active');
              clock.changeWriteTime(active);
              clock.updateSizes();
              clock.drawBackground();
            }
        };

        var speakTimeButton = document.getElementById("speak-time-button");
        speakTimeButton.onclick = function () {
            this.classList.toggle('active');
            clock.changeSpeakTime(this.classList.contains('active'));
        };

        var writeDateButton = document.getElementById("write-date-button");
        writeDateButton.onclick = function () {
              this.classList.toggle('active');
              var active = this.classList.contains('active');
              clock.changeWriteDate(active);
              clock.updateSizes();
              clock.drawBackground();
        };

        var writeSecondsButton = document.getElementById("write-seconds-button");
        var that = this;
        writeSecondsButton.onclick = function () {
              this.classList.toggle('active');
              var active = this.classList.contains('active');
              clock.changeWriteSeconds(active);
        };

        var setTimeButton = document.getElementById("set-time-button");
        setTimeButton.onclick = function () {

          if (clock.setTime) {
            clock.setTime = false;
            clock.isSmiley = false;
            document.getElementById("set-time-button").classList.remove("active");

          } else {
            clock.setTime = true;
            clock.isSmiley = false;

            clock.setTimeGame = false;
            document.getElementById("set-timeGame-button").classList.remove("active");
            document.getElementById("set-time-button").classList.add("active");

            clock.writeTimeInSetTime();
          }

        }

        var setTimeGameButton = document.getElementById("set-timeGame-button");
        setTimeGameButton.onclick = function () {
          if (clock.setTimeGame) {
            clock.setTimeGame = false;
            clock.isSmiley = false;
            clock.timeToBeDisplayed = {
              'hours': undefined,
              'minutes': undefined,
              'seconds': undefined
            };
            document.getElementById("set-timeGame-button").classList.remove("active");
            document.getElementById("write-time-button").classList.remove("active");
            clock.changeWriteTime(false);

          } else {
            clock.setTimeGame = true;
            clock.writeDate = false;
            clock.timeToBeDisplayed = {
              'hours': undefined,
              'minutes': undefined,
              'seconds': undefined
            };
            clock.isSmiley = false;

            clock.setTime = false;
            document.getElementById("set-time-button").classList.remove("active");
            document.getElementById("set-timeGame-button").classList.add("active");
            document.getElementById("write-time-button").classList.add("active");

            clock.handAngles['seconds'] = 0;
            clock.handAngles['minutes'] = 0;
            clock.handAngles['hours'] = 0;

            clock.writeTimeInSetTimeGame();
            if (clock.speakTime) {
              clock.sayTime(clock.timeToBeDisplayed['hours'], clock.timeToBeDisplayed['minutes']);
            }

          }

        }

        var touchScreen = ('ontouchstart' in window || navigator.maxTouchPoints > 0 || navigator.msMaxTouchPoints > 0);
        if (touchScreen) {
          clock.clockCanvasElem.addEventListener('touchstart', handleOnMouseDown, false);
          clock.clockCanvasElem.addEventListener('touchend', handleOnMouseUp, false);
          clock.clockCanvasElem.addEventListener('touchmove', handleOnMouseMove, false);

        }
        else {
          clock.clockCanvasElem.onmousedown = handleOnMouseDown;
          clock.clockCanvasElem.onmouseup = handleOnMouseUp;
          clock.clockCanvasElem.onmousemove = handleOnMouseMove;
        }

        function handleOnMouseDown(e){
          var handNames = ['hours', 'minutes', 'seconds'];
          var tempPos = [0.400,0.607,0.8125];

          if (touchScreen) e = e.touches[0];

          for(var i=0;i<3;i++){
            var name = handNames[i];
            var tempRadius = clock.radius * 0.08;
            var tempX = clock.centerX + clock.handSizes[name] * tempPos[i] * Math.sin(clock.handAngles[name]);
            var tempY = clock.centerY - clock.handSizes[name] * tempPos[i] * Math.cos(clock.handAngles[name]);
            const rect = clock.clockCanvasElem.getBoundingClientRect();
            const canvasX = e.clientX - rect.left;
            const canvasY = e.clientY - rect.top;
            clock.canvasX = canvasX;
            clock.canvasY = canvasY;
            var dist = Math.sqrt(Math.pow(tempX - canvasX, 2) + Math.pow(tempY - canvasY, 2));

            if (dist <= tempRadius){
              clock.isDrag = true;
              clock.selectedHand = name;
              clock.initiateAngles = true;
              break;
            }
          }
        }

        function handleOnMouseUp(e) {
           clock.isDrag = false;
           clock.ctr = 0;
           clock.ctr1 = 0;
           for (var prop in this.handAngles) {
               this.initialAngles[prop] = this.handAngles[prop];
           }

        }

        function handleOnMouseMove(e) {
          if (touchScreen) e = e.touches[0];
          const rect = clock.clockCanvasElem.getBoundingClientRect();
          const canvasX = e.clientX - rect.left;
          const canvasY = e.clientY - rect.top;
          clock.canvasX = canvasX;
          clock.canvasY = canvasY;

          if(clock.setTimeGame){
            var handNames = clock.writeSeconds ? ['hours', 'minutes', 'seconds'] : ['hours', 'minutes'];
            var targetAngles = [];

            targetAngles.push (Math.PI / 6 * (clock.timeToBeDisplayed['hours']%12) + Math.PI / 360 * clock.timeToBeDisplayed['minutes']);
            targetAngles.push(Math.PI / 30 * clock.timeToBeDisplayed['minutes'] + Math.PI / 1800 * clock.timeToBeDisplayed['seconds']);
            targetAngles.push(Math.PI / 30 * clock.timeToBeDisplayed['seconds']);


            var ctr = 0;
            for(var i=0;i<handNames.length;i++){
              var name = handNames[i];
              var angle = clock.handAngles[name] % (2 * Math.PI);
              var target = targetAngles[i];

              var diff = Math.abs(angle - target);

              if (diff < 3*Math.PI/180) {
                ctr++;
              }
            }
            if(ctr==handNames.length){
              clock.isSmiley = true;
            }else{
              clock.isSmiley = false;
            }

          }
          if(clock.setTime){
            clock.writeTimeInSetTime();
            if (clock.isDrag && clock.speakTime) {
              clock.sayTimeWhenHandsStop();
            }
          }

        }

        document.getElementById("stop-button").addEventListener('click', function (event) {
          var stateObj = {
              face : clock.face,
              writeTime : clock.writeTime,
              speakTime : clock.speakTime,
              writeDate : clock.writeDate,
              writeSeconds : clock.writeSeconds,
              isSetTime : clock.setTime,
              isSetTimeGame : clock.setTimeGame,
              isSmiley : clock.isSmiley,
              handAngles : clock.handAngles,
              timeToBeDisplayed : clock.timeToBeDisplayed,
              show_am_pm: show_am_pm,
              show_mins: show_mins,
              selectedTimezoneId: selectedTimezoneId
            }
            activity.getDatastoreObject().setDataAsText(stateObj);
            activity.getDatastoreObject().save(function (error) {
                if (error === null) {
                    console.log("write done.");
                } else {
                    console.log("write failed.");
                }
            });
        });
    });
});
