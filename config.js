const CONFIG = {
    // To change the status, run:  python flip.py yes   (or)   python flip.py no
    // flip.py sets both lines below AND the YES/NO, photo and link preview in index.html.
    // Editing by hand? Change isFlooded AND statusSince, or the page shows the wrong time.
    isFlooded: false,

    // When isFlooded was last changed. Keep this exact format, with the Pacific offset at the end:
    // -07:00 from mid-March to early November (daylight time), -08:00 the rest of the year.
    statusSince: "2026-03-18T10:55:00-07:00",

    // Traffic cams (TripCheck)
    cam1: "https://tripcheck.com/RoadCams/cams/Fern%20Hill%20Rd%20at%20Taylor%20Way_pid3782.JPG",
    cam2: "https://tripcheck.com/RoadCams/cams/Fern%20Hill%20Rd%20at%20Taylor%20Way_pid4523.jpg",
    cam3: "https://tripcheck.com/RoadCams/cams/Fern%20Hill%20Rd%20at%20Geiger%20Rd_pid4521.jpg"

};
