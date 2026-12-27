# ربط Samsung U8000F وتثبيت W8k IPTV

موديل UE50U8000FKXXU من سنة 2025 بدقة 3840×2160. تضع سامسونج U8000F في المجموعة 25TV_BASIC1، منصة الإصدار Tizen 9.0 وTV Extension 9.0 أو أحدث. قد يتغير إصدار النظام المثبت بعد تحديثات One UI. يمكن التحقق من إصدار الجهاز بعد توصيله. [الموديل البريطاني](https://www.samsung.com/uk/support/model/UE50U8000FKXXU/) · [جدول المنصات](https://developer.samsung.com/smarttv/develop/specifications/tv-model-groups.html)

1. اربط التلفزيون والماك بنفس الراوتر. سجّل عنوان الماك الحالي من إعدادات الشبكة.
2. افتح Home ثم Apps ثم Apps Settings على التلفزيون. أدخل 12345 بالريموت أو زر لوحة الأرقام. فعّل Developer Mode وضع عنوان الماك في Host PC IP. أعد تشغيل التلفزيون.
3. اقرأ عنوان التلفزيون من حالة الشبكة ثم إعدادات IP. من مجلد المشروع اتصل باستخدام ‎.tools/tizen-studio/tools/sdb connect TV_IP:26101 ثم ‎.tools/tizen-studio/tools/sdb devices. استبدل TV_IP بعنوان التلفزيون. يجب أن تظهر حالة device.
4. افتح ‎.tools/tizen-studio/tools/certificate-manager/certificate-manager.app على الماك. اختر إضافة ملف شهادة Samsung ثم TV. سجّل الدخول بنفسك وأنشئ شهادة مؤلف وشهادة موزع للتطوير، وأضف DUID الخاص بالتلفزيون المتصل. سمِّ الملف W8kTV أو احتفظ بالاسم الذي اخترته. احتفظ بنسخة احتياطية آمنة من شهادة المؤلف وكلمة مرورها خارج Git. يستخدم تحديث التطبيق المنشور نفس هوية المؤلف.
5. إذا طلب الجهاز الإذن بالتثبيت، افتح Device Manager، واضغط على التلفزيون ثم Permit to install applications. استخدم ملف الشهادة الذي يحتوي على DUID لهذا الجهاز.
6. شغّل ‎scripts/install-tv.sh TV_IP W8kTV بعد استبدال العنوان واسم الملف. يبني السكربت الحزمة ويفحص وجود توقيعي المؤلف والموزع قبل التثبيت وإطلاق التطبيق. يتحقق التلفزيون من صلاحية التواقيع فعلياً عند التثبيت.
7. اختر فيلماً ثم جرّب التوقّف والاستئناف والرجوع. شغّل بثاً مباشراً وبدّل القناة ثم أعد فتح التطبيق وتحقق من المفضلة. بعد إعداد التحديث السحابي أطفئ الماك وكرّر التشغيل من التلفزيون.

أدوات المشروع على Intel macOS تشمل Tizen Studio CLI وSamsung TV Extension 10.0 وSamsung Certificate Extension 2.0.75. التهيئة والتوقيع إجراءات تطوير محلية، وتوزيع التطبيق من المتجر له اعتماد مستقل. [إعداد SDK](https://developer.samsung.com/smarttv/develop/getting-started/setting-up-sdk/installing-tv-sdk.html) · [اتصال الجهاز](https://developer.samsung.com/smarttv/develop/getting-started/using-sdk/tv-device.html) · [شهادات سامسونج](https://developer.samsung.com/tizen/certificate-signing/creating-certificate.html)
