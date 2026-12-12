define(function() {
    /*
        Moon phase data model and various utility methods.

        Accessible properties:
        -> functions
        update_moon_calculations()
        moon_phase_name()

        -> Julian Date
        julian_date

        -> Age
        days_old
        hours_old
        minutes_old

        -> Lunation
        phase_of_moon
        lunation

        -> Visibility
        percent_of_full_moon

        -> Selenography
        selenographic_deg
        west_or_east
        rise_or_set

        -> Next new-moon
        days_until_new_moon
        next_new_moon_date

        -> Next full-moon
        days_until_full_moon
        next_full_moon_date

        -> Next lunar-eclipse
        days_until_lunar_eclipse
        next_lunar_eclipse_date

        -> Next solar-eclipse
        days_until_solar_eclipse
        next_solar_eclipse_date
    */

    'use strict';

    var self = {};
    var new_moon_array, full_moon_array, first_quarter_array, last_quarter_array;
    var currOffset = (new Date()).getTimezoneOffset() * 60;

    /*
        Init hard coded, tuples for New, First Quarter, Full Last
        Quarter Moon UTC data.

        T2018 to T2028 data from
        http://sunearth.gsfc.nasa.gov/eclipse/phase/phasecat.html (now
        only found on web.archive.org) algorithms used in predicting
        the phases of the Moon and eclipses are based on Jean Meeus'
        Astronomical Algorithms (Willmann-Bell, Inc.,T1998). All
        calculations are by Fred Espenak, and he assumes full
        responsibility for their accuracy. Permission is freely
        granted to reproduce this data when accompanied by an
        acknowledgment.

        Data is all UTC and in YYYY-MM-DD HH:MM format, with New and
        Full Moon arrays with an extra end character for eclipse types
        T=Total (Solar), A=Annular (Solar), H=Hybrid (Solar
        Annular/Total), P=Partial (Solar), t=Total (Lunar Umbral),
        p=Partial (Lunar Umbral), n=Penumbral (Lunar), _=none.
    */

        new_moon_array = ["2025-01-29T12:36_","2025-02-28T00:45_","2025-03-29T10:58P","2025-04-27T19:31_","2025-05-27T03:02_","2025-06-25T10:31_","2025-07-24T19:11_","2025-08-23T06:06_","2025-09-21T19:54P","2025-10-21T12:25_","2025-11-20T06:47_","2025-12-20T01:43_","2026-01-18T19:52_","2026-02-17T12:01A","2026-03-19T01:23_","2026-04-17T11:52_","2026-05-16T20:01_","2026-06-15T02:54_","2026-07-14T09:43_","2026-08-12T17:37T","2026-09-11T03:27_","2026-10-10T15:50_","2026-11-09T07:02_","2026-12-09T00:52_","2027-01-07T20:24_","2027-02-06T15:56A","2027-03-08T09:29_","2027-04-06T23:51_","2027-05-06T10:58_","2027-06-04T19:40_","2027-07-04T03:02_","2027-08-02T10:05T","2027-08-31T17:41_","2027-09-30T02:36_","2027-10-29T13:36_","2027-11-28T03:24_","2027-12-27T20:12_","2028-01-26T15:12A","2028-02-25T10:37_","2028-03-26T04:31_","2028-04-24T19:47_","2028-05-24T08:16_","2028-06-22T18:27_","2028-07-22T03:02T","2028-08-20T10:44_","2028-09-18T18:24_","2028-10-18T02:57_","2028-11-16T13:18_","2028-12-16T02:06_","2029-01-14T17:24P","2029-02-13T10:31_","2029-03-15T04:19_","2029-04-13T21:40_","2029-05-13T13:42_","2029-06-12T03:51P","2029-07-11T15:51P","2029-08-10T01:56_","2029-09-08T10:44_","2029-10-07T19:14_","2029-11-06T04:24_","2029-12-05T14:52P","2030-01-04T02:49_","2030-02-02T16:07_","2030-03-04T06:35_","2030-04-02T22:02_","2030-05-02T14:12_","2030-06-01T06:21A","2030-06-30T21:34_","2030-07-30T11:11_","2030-08-28T23:07_","2030-09-27T09:55_","2030-10-26T20:17_","2030-11-25T06:46T","2030-12-24T17:32_","2031-01-23T04:31_","2031-02-21T15:49_","2031-03-23T03:49_","2031-04-21T16:57_","2031-05-21T07:17A","2031-06-19T22:25_","2031-07-19T13:40_","2031-08-18T04:32_","2031-09-16T18:47_","2031-10-16T08:21_","2031-11-14T21:10H","2031-12-14T09:06_","2032-01-12T20:07_","2032-02-11T06:24_","2032-03-11T16:25_","2032-04-10T02:39_","2032-05-09T13:36A","2032-06-08T01:32_","2032-07-07T14:41_","2032-08-06T05:11_","2032-09-04T20:57_","2032-10-04T13:26_","2032-11-03T05:45P","2032-12-02T20:53_","2033-01-01T10:17_","2033-01-30T22:00_","2033-03-01T08:23_","2033-03-30T17:52T","2033-04-29T02:46_","2033-05-28T11:36_","2033-06-26T21:07_","2033-07-26T08:12_","2033-08-24T21:40_","2033-09-23T13:40P","2033-10-23T07:28_","2033-11-22T01:39_","2033-12-21T18:47_"];
        full_moon_array = ["2025-01-13T22:27_","2025-02-12T13:53_","2025-03-14T06:55t","2025-04-13T00:22_","2025-05-12T16:56_","2025-06-11T07:44_","2025-07-10T20:37_","2025-08-09T07:55_","2025-09-07T18:09t","2025-10-07T03:47_","2025-11-05T13:19_","2025-12-04T23:14_","2026-01-03T10:03_","2026-02-01T22:09_","2026-03-03T11:38t","2026-04-02T02:12_","2026-05-01T17:23_","2026-05-31T08:45_","2026-06-29T23:57_","2026-07-29T14:36_","2026-08-28T04:18p","2026-09-26T16:49_","2026-10-26T04:12_","2026-11-24T14:53_","2026-12-24T01:28_","2027-01-22T12:17_","2027-02-20T23:23n","2027-03-22T10:44_","2027-04-20T22:27_","2027-05-20T10:59_","2027-06-19T00:44_","2027-07-18T15:45_","2027-08-17T07:29n","2027-09-15T23:04_","2027-10-15T13:47_","2027-11-14T03:26_","2027-12-13T16:09_","2028-01-12T04:03p","2028-02-10T15:04_","2028-03-11T01:06_","2028-04-09T10:27_","2028-05-08T19:49_","2028-06-07T06:09_","2028-07-06T18:11p","2028-08-05T08:10_","2028-09-03T23:48_","2028-10-03T16:25_","2028-11-02T09:17_","2028-12-02T01:40_","2028-12-31T16:48t","2029-01-30T06:03_","2029-02-28T17:10_","2029-03-30T02:26_","2029-04-28T10:37_","2029-05-27T18:37_","2029-06-26T03:22t","2029-07-25T13:36_","2029-08-24T01:51_","2029-09-22T16:29_","2029-10-22T09:28_","2029-11-21T04:03_","2029-12-20T22:46t","2030-01-19T15:54_","2030-02-18T06:20_","2030-03-19T17:56_","2030-04-18T03:20_","2030-05-17T11:19_","2030-06-15T18:41p","2030-07-15T02:12_","2030-08-13T10:44_","2030-09-11T21:18_","2030-10-11T10:47_","2030-11-10T03:30_","2030-12-09T22:40n","2031-01-08T18:26_","2031-02-07T12:46_","2031-03-09T04:30_","2031-04-07T17:21_","2031-05-07T03:40n","2031-06-05T11:58n","2031-07-04T19:01_","2031-08-03T01:45_","2031-09-01T09:20_","2031-09-30T18:58_","2031-10-30T07:33n","2031-11-28T23:18_","2031-12-28T17:33_","2032-01-27T12:52_","2032-02-26T07:43_","2032-03-27T00:46_","2032-04-25T15:10t","2032-05-25T02:37_","2032-06-23T11:32_","2032-07-22T18:51_","2032-08-21T01:47_","2032-09-19T09:30_","2032-10-18T18:58t","2032-11-17T06:42_","2032-12-16T20:49_","2033-01-15T13:07_","2033-02-14T07:04_","2033-03-16T01:37_","2033-04-14T19:17t","2033-05-14T10:43_","2033-06-12T23:19_","2033-07-12T09:29_","2033-08-10T18:08_","2033-09-09T02:20_","2033-10-08T10:58t","2033-11-06T20:32_","2033-12-06T07:22_"];
        first_quarter_array = ["2025-01-06T23:56Z","2025-02-05T08:02Z","2025-03-06T16:32Z","2025-04-05T02:15Z","2025-05-04T13:52Z","2025-06-03T03:41Z","2025-07-02T19:30Z","2025-08-01T12:41Z","2025-08-31T06:25Z","2025-09-29T23:54Z","2025-10-29T16:21Z","2025-11-28T06:59Z","2025-12-27T19:10Z","2026-01-26T04:47Z","2026-02-24T12:28Z","2026-03-25T19:18Z","2026-04-24T02:32Z","2026-05-23T11:11Z","2026-06-21T21:55Z","2026-07-21T11:06Z","2026-08-20T02:46Z","2026-09-18T20:44Z","2026-10-18T16:13Z","2026-11-17T11:48Z","2026-12-17T05:43Z","2027-01-15T20:34Z","2027-02-14T07:58Z","2027-03-15T16:25Z","2027-04-13T22:57Z","2027-05-13T04:44Z","2027-06-11T10:56Z","2027-07-10T18:39Z","2027-08-09T04:54Z","2027-09-07T18:31Z","2027-10-07T11:47Z","2027-11-06T08:00Z","2027-12-06T05:22Z","2028-01-05T01:40Z","2028-02-03T19:10Z","2028-03-04T09:02Z","2028-04-02T19:15Z","2028-05-02T02:26Z","2028-05-31T07:37Z","2028-06-29T12:10Z","2028-07-28T17:40Z","2028-08-27T01:36Z","2028-09-25T13:10Z","2028-10-25T04:53Z","2028-11-24T00:15Z","2028-12-23T21:45Z","2029-01-22T19:23Z","2029-02-21T15:10Z","2029-03-23T07:33Z","2029-04-21T19:50Z","2029-05-21T04:16Z","2029-06-19T09:54Z","2029-07-18T14:14Z","2029-08-16T18:55Z","2029-09-15T01:29Z","2029-10-14T11:09Z","2029-11-13T00:35Z","2029-12-12T17:49Z","2030-01-11T14:06Z","2030-02-10T11:49Z","2030-03-12T08:48Z","2030-04-11T02:57Z","2030-05-10T17:11Z","2030-06-09T03:36Z","2030-07-08T11:02Z","2030-08-06T16:43Z","2030-09-04T21:55Z","2030-10-04T03:56Z","2030-11-02T11:56Z","2030-12-01T22:57Z","2030-12-31T13:36Z","2031-01-30T07:43Z","2031-03-01T04:02Z","2031-03-31T00:32Z","2031-04-29T19:19Z","2031-05-29T11:20Z","2031-06-28T00:19Z","2031-07-27T10:35Z","2031-08-25T18:40Z","2031-09-24T01:20Z","2031-10-23T07:36Z","2031-11-21T14:45Z","2031-12-21T00:00Z","2032-01-19T12:14Z","2032-02-18T03:29Z","2032-03-18T20:56Z","2032-04-17T15:24Z","2032-05-17T09:43Z","2032-06-16T03:00Z","2032-07-15T18:32Z","2032-08-14T07:51Z","2032-09-12T18:49Z","2032-10-12T03:48Z","2032-11-10T11:33Z","2032-12-09T19:09Z","2033-01-08T03:34Z","2033-02-06T13:34Z","2033-03-08T01:27Z","2033-04-06T15:14Z","2033-05-06T06:45Z","2033-06-04T23:39Z","2033-07-04T17:12Z","2033-08-03T10:26Z","2033-09-02T02:24Z","2033-10-01T16:33Z","2033-10-31T04:46Z","2033-11-29T15:15Z","2033-12-29T00:20Z"];
        last_quarter_array = ["2025-01-21T20:31Z","2025-02-20T17:33Z","2025-03-22T11:30Z","2025-04-21T01:36Z","2025-05-20T11:59Z","2025-06-18T19:19Z","2025-07-18T00:38Z","2025-08-16T05:12Z","2025-09-14T10:33Z","2025-10-13T18:13Z","2025-11-12T05:28Z","2025-12-11T20:52Z","2026-01-10T15:48Z","2026-02-09T12:43Z","2026-03-11T09:39Z","2026-04-10T04:52Z","2026-05-09T21:10Z","2026-06-08T10:00Z","2026-07-07T19:29Z","2026-08-06T02:21Z","2026-09-04T07:51Z","2026-10-03T13:25Z","2026-11-01T20:28Z","2026-12-01T06:09Z","2026-12-30T18:59Z","2027-01-29T10:55Z","2027-02-28T05:16Z","2027-03-30T00:54Z","2027-04-28T20:18Z","2027-05-28T13:58Z","2027-06-27T04:54Z","2027-07-26T16:55Z","2027-08-25T02:27Z","2027-09-23T10:20Z","2027-10-22T17:29Z","2027-11-21T00:48Z","2027-12-20T09:11Z","2028-01-18T19:26Z","2028-02-17T08:08Z","2028-03-17T23:23Z","2028-04-16T16:37Z","2028-05-16T10:43Z","2028-06-15T04:27Z","2028-07-14T20:57Z","2028-08-13T11:45Z","2028-09-12T00:46Z","2028-10-11T11:57Z","2028-11-09T21:26Z","2028-12-09T05:39Z","2029-01-07T13:26Z","2029-02-05T21:52Z","2029-03-07T07:52Z","2029-04-05T19:51Z","2029-05-05T09:48Z","2029-06-04T01:19Z","2029-07-03T17:58Z","2029-08-02T11:15Z","2029-09-01T04:33Z","2029-09-30T20:57Z","2029-10-30T11:32Z","2029-11-28T23:48Z","2029-12-28T09:49Z","2030-01-26T18:14Z","2030-02-25T01:58Z","2030-03-26T09:51Z","2030-04-24T18:39Z","2030-05-24T04:57Z","2030-06-22T17:19Z","2030-07-22T08:07Z","2030-08-21T01:15Z","2030-09-19T19:56Z","2030-10-19T14:50Z","2030-11-18T08:32Z","2030-12-18T00:01Z","2031-01-16T12:47Z","2031-02-14T22:50Z","2031-03-16T06:36Z","2031-04-14T12:58Z","2031-05-13T19:07Z","2031-06-12T02:20Z","2031-07-11T11:50Z","2031-08-10T00:24Z","2031-09-08T16:14Z","2031-10-08T10:50Z","2031-11-07T07:02Z","2031-12-07T03:20Z","2032-01-05T22:04Z","2032-02-04T13:49Z","2032-03-05T01:47Z","2032-04-03T10:10Z","2032-05-02T16:02Z","2032-05-31T20:51Z","2032-06-30T02:12Z","2032-07-29T09:25Z","2032-08-27T19:33Z","2032-09-26T09:12Z","2032-10-26T02:29Z","2032-11-24T22:48Z","2032-12-24T20:39Z","2033-01-23T17:46Z","2033-02-22T11:53Z","2033-03-24T01:50Z","2033-04-22T11:42Z","2033-05-21T18:29Z","2033-06-19T23:29Z","2033-07-19T04:07Z","2033-08-17T09:43Z","2033-09-15T17:34Z","2033-10-15T04:47Z","2033-11-13T20:09Z","2033-12-13T15:28Z"];
     


    self.update_moon_calculations = function() {
        /*
            Generate all Moon data ready for display.
        */

        var currDate = (new Date().getTime()) / 1000;

        var SECONDS_PER_DAY = 86400;
        var last_new_moon_sec = last_new_moon_sec_at_time(currDate);
        var next_new_moon_sec = next_new_moon_sec_at_time(currDate);
        var last_full_moon_sec = last_full_moon_sec_at_time(currDate);
        var next_full_moon_sec = next_full_moon_sec_at_time(currDate);
        var last_quarter_moon_sec = last_quarter_moon_sec_at_time(currDate);
        var next_quarter_moon_sec = next_quarter_moon_sec_at_time(currDate);

        /* Calculate phase percent of Moon based on nearest two data values */
        if (next_full_moon_sec <= next_new_moon_sec) {
            if (next_quarter_moon_sec <= next_full_moon_sec) {
                self.phase_of_moon = (last_new_moon_sec / (last_new_moon_sec + next_quarter_moon_sec)) * 0.25;
            } else {
                self.phase_of_moon = (last_quarter_moon_sec / (last_quarter_moon_sec + next_full_moon_sec)) * 0.25 + 0.25;
            }
        } else {
            if (next_quarter_moon_sec <= next_new_moon_sec) {
                self.phase_of_moon = (last_full_moon_sec / (last_full_moon_sec + next_quarter_moon_sec)) * 0.25 + 0.5;
            } else {
                self.phase_of_moon = (last_quarter_moon_sec / (last_quarter_moon_sec + next_new_moon_sec)) * 0.25 + 0.75;
            }
        }

        /* Generate interesting human readable values */
        self.percent_of_full_moon = (Math.cos(((self.phase_of_moon + 0.5) / 0.5 * Math.PI)) + 1) * 0.5;
        self.julian_date = 2452135 + ((currDate - 997700400) / SECONDS_PER_DAY);
        self.lunation = lunation_at_time(currDate);
        var day_with_fraction = last_new_moon_sec / SECONDS_PER_DAY;
        self.days_old = Math.floor(day_with_fraction);
        self.hours_old = Math.floor((day_with_fraction - self.days_old) * 24);
        self.minutes_old = Math.floor((((day_with_fraction - self.days_old) * 24) - self.hours_old) * 60);
        self.days_until_new_moon = next_new_moon_sec / SECONDS_PER_DAY;
        self.next_new_moon_date = currDate + next_new_moon_sec - correct_for_tz_and_dst(currDate + next_new_moon_sec);
        self.days_until_full_moon = next_full_moon_sec / SECONDS_PER_DAY;
        self.next_full_moon_date = currDate + next_full_moon_sec - correct_for_tz_and_dst(currDate + next_full_moon_sec);

        /* Eclipse information */
        self.next_lunar_eclipse_sec = next_lunar_eclipse_sec_at_time(currDate);
        var next_solar_eclipse_sec = next_solar_eclipse_sec_at_time(currDate);
        self.last_lunar_eclipse_sec = last_lunar_eclipse_sec_at_time(currDate);
        self.days_until_lunar_eclipse = self.next_lunar_eclipse_sec / SECONDS_PER_DAY;
        self.next_lunar_eclipse_date = currDate + self.next_lunar_eclipse_sec - correct_for_tz_and_dst(currDate + self.next_lunar_eclipse_sec);
        self.days_until_solar_eclipse = next_solar_eclipse_sec / SECONDS_PER_DAY;
        self.next_solar_eclipse_date = currDate + next_solar_eclipse_sec - correct_for_tz_and_dst(currDate + next_solar_eclipse_sec);

        /* Selenographic terminator longitude */
        var selenographic_tmp = 270 + (self.phase_of_moon * 360);
        if (selenographic_tmp >= 360) {
            selenographic_tmp -= 360;
        }
        if (selenographic_tmp >= 270) {
            selenographic_tmp -= 360;
        } else if (selenographic_tmp >= 180) {
            selenographic_tmp -= 180;
        } else if (selenographic_tmp >= 90) {
            selenographic_tmp -= 180;
        }
        selenographic_tmp = -selenographic_tmp;
        if (selenographic_tmp < 0) {
            self.west_or_east = "west";
        } else {
            self.west_or_east = "east";
        }
        self.selenographic_deg = Math.abs(selenographic_tmp);
        if (self.phase_of_moon >= 0.5) {
            self.rise_or_set = "Sunset";
        } else {
            self.rise_or_set = "Sunrise";
        }
    };


    function correct_for_tz_and_dst(date_sec_of_event) {
        /*
            Time-zone and/or daylight-saving correction (internal data is UTC).
        */

        return currOffset;
        // if (time.daylight === 0 || time.localtime(date_sec_of_event)[8] === 0) {
        //     /* Time-zone correction */
        //     return time.timezone;
        // } else {
        //     /* Time-zone & daylight saving correction */
        //     return time.altzone;
        // }
    }


    self.moon_phase_name = function() {
        /*
            Return the moon image name for a given phase value.
        */

        if (self.phase_of_moon >= 0 && self.phase_of_moon < 0.025) {
            return "phase-0";
            // return "New Moon";
        } else if (self.phase_of_moon >= 0.025 && self.phase_of_moon < 0.225) {
            return "phase-1";
            // return "Waxing Crescent";
        } else if (self.phase_of_moon >= 0.225 && self.phase_of_moon < 0.275) {
            return "phase-2";
            // return "First Quarter";
        } else if (self.phase_of_moon >= 0.275 && self.phase_of_moon < 0.475) {
            return "phase-3";
            // return "Waxing Gibbous";
        } else if (self.phase_of_moon >= 0.475 && self.phase_of_moon < 0.525) {
            return "phase-4";
            // return "Full Moon";
        } else if (self.phase_of_moon >= 0.525 && self.phase_of_moon < 0.735) {
            return "phase-5";
            // return "Waning Gibbous";
        } else if (self.phase_of_moon >= 0.735 && self.phase_of_moon < 0.775) {
            return "phase-6";
            // return "Last Quarter";
        } else if (self.phase_of_moon >= 0.775 && self.phase_of_moon < 0.975) {
            return "phase-7";
            // return "Waning Crescent";
        } else {
            return "phase-0";
            // return "New Moon";
        }
    };


    function next_full_moon_sec_at_time(now) {
        /*
            Return seconds to the next Full Moon.
        */

        var next;
        for (var i = 0; i < full_moon_array.length; i++) {
            var date_string = full_moon_array[i];
            next = Date.parse(date_string.slice(0, -1) + "Z") / 1000;
            if (next >= now) {
                break;
            }
        }
        return next - now;
    }


    function next_new_moon_sec_at_time(now) {
        /*
            Return seconds to the next New Moon.
        */

        var next;
        for (var i = 0; i < new_moon_array.length; i++) {
            var date_string = new_moon_array[i];
            next = Date.parse(date_string.slice(0, -1) + "Z") / 1000;
            if (next >= now) {
                break;
            }
        }
        return next - now;
    }


    function next_quarter_moon_sec_at_time(now) {
        /*
            Return seconds to the next Quater Moon phase (could be First or Last).
        */

        var next1, next2;
        for (var i = 0; i < first_quarter_array.length; i++) {
            var date_string = first_quarter_array[i];
            next1 = Date.parse(date_string) / 1000;
            if (next1 >= now) {
                break;
            }
        }
        for (var i = 0; i < last_quarter_array.length; i++) {
            var date_string = last_quarter_array[i];
            next2 = Date.parse(date_string) / 1000;
            if (next2 >= now) {
                break;
            }
        }
        var next = Math.min(next1, next2);
        return next - now;
    }


    function last_full_moon_sec_at_time(now) {
        /*
            Return (positive) seconds since the last Full Moon.
        */

        var last;
        for (var i = 0; i < full_moon_array.length; i++) {
            var date_string = full_moon_array[i];
            var then = Date.parse(date_string.slice(0, -1) + "Z") / 1000;
            if (then >= now) {
                break;
            }
            last = then;
        }
        return now - last;
    }


    function last_new_moon_sec_at_time(now) {
        /*
            Return (positive) seconds since the last New Moon.
        */

        var last;
        for (var i = 0; i < new_moon_array.length; i++) {
            var date_string = new_moon_array[i];
            var then = Date.parse(date_string.slice(0, -1) + "Z") / 1000;
            if (then >= now) {
                break;
            }
            last = then;
        }
        return now - last;
    }


    function last_quarter_moon_sec_at_time(now) {
        /*
            Return (positive) seconds to the last Quater Moon phase (could be First or Last).
        */

        var last1, last2;
        for (var i = 0; i < first_quarter_array.length; i++) {
            var date_string = first_quarter_array[i];
            var then = Date.parse(date_string) / 1000;
            if (then >= now) {
                break;
            }
            last1 = then;
        }
        for (var i = 0; i < last_quarter_array.length; i++) {
            var date_string = last_quarter_array[i];
            var then = Date.parse(date_string) / 1000;
            if (then >= now) {
                break;
            }
            last2 = then;
        }
        var last = Math.max(last1, last2);
        return now - last;
    }


    function lunation_at_time(now) {
        /*
            Return lunation number, 0 started on Dec 18, 1922, current data set starts as 2008
        */

        self.lunation = 1051;
        for (var i = 0; i < new_moon_array.length; i++) {
            var date_string = new_moon_array[i];
            var next = Date.parse(date_string.slice(0, -1) + "Z") / 1000;
            if (next >= now) {
                break;
            }
            self.lunation += 1;
        }
        return self.lunation;
    }


    function next_lunar_eclipse_sec_at_time(now) {
        /*
            Return (positive) seconds to the next Lunar eclipe or -1.
        */

        for (var i = 0; i < full_moon_array.length; i++) {
            var date_string = full_moon_array[i];
            if (date_string.slice(-1) !== "_") {
                var next = Date.parse(date_string.slice(0, -1) + "Z") / 1000;
                if (next >= now) {
                    return next - now;
                }
            }
        }
        return -1;
    }


    function last_lunar_eclipse_sec_at_time(now) {
        /*
            Return (positive) seconds to the last Lunar eclipe or -1.
        */

        var last = -1;
        for (var i = 0; i < full_moon_array.length; i++) {
            var date_string = full_moon_array[i];
            if (date_string.slice(-1) !== "_") {
                var then = Date.parse(date_string.slice(0, -1) + "Z") / 1000;
                if (then >= now) {
                    break;
                }
                last = then;
            }
        }
        if (last === -1) {
            return -1;
        } else {
            return now - last;
        }
    }


    function next_solar_eclipse_sec_at_time(now) {
        /*
            Return (positive) seconds to the next Solar eclipe or -1.
        */

        for (var i = 0; i < new_moon_array.length; i++) {
            var date_string = new_moon_array[i];
            if (date_string.slice(-1) !== "_") {
                var next = Date.parse(date_string.slice(0, -1) + "Z") / 1000;
                if (next >= now) {
                    return next - now;
                }
            }
        }
        return -1;
    }

    return self;
});
