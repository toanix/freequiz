/* ===========================================
   Sample quizzes (seed cho Turso)
   =========================================== */
function uid(prefix = 'id') {
  return prefix + '_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function getSampleQuizzes() {
  const now = Date.now();
  return [
    {
      id: 'sample_1',
      mine: false,
      title: 'Kiến thức tổng quát cơ bản',
      description: 'Bộ câu hỏi vui về thế giới xung quanh: địa lý, khoa học và đời sống.',
      category: 'Kiến thức chung',
      coverImage: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1200&q=70',
      createdAt: now - 86400000 * 3,
      updatedAt: now - 86400000 * 3,
      questions: [
        {
          id: uid('q'),
          type: 'multiple-choice',
          question: 'Hành tinh nào được gọi là "Hành tinh Đỏ"?',
          image: '',
          points: 1,
          options: [
            { id: uid('o'), text: 'Sao Kim', isCorrect: false },
            { id: uid('o'), text: 'Sao Hỏa', isCorrect: true },
            { id: uid('o'), text: 'Sao Mộc', isCorrect: false },
            { id: uid('o'), text: 'Sao Thủy', isCorrect: false }
          ]
        },
        {
          id: uid('q'),
          type: 'true-false',
          question: 'Hãy xác định các nhận định sau là Đúng hay Sai:',
          image: '',
          points: 1,
          statements: [
            { id: uid('s'), text: 'Nước sôi ở 100°C tại mực nước biển.', isCorrect: true },
            { id: uid('s'), text: 'Cá voi là một loài cá.', isCorrect: false },
            { id: uid('s'), text: 'Ánh sáng di chuyển nhanh hơn âm thanh.', isCorrect: true }
          ]
        },
        {
          id: uid('q'),
          type: 'short-answer',
          question: 'Thủ đô của Việt Nam là gì?',
          image: '',
          points: 1,
          answerType: 'text',
          acceptedAnswers: ['Hà Nội', 'Ha Noi', 'Hanoi'],
          caseSensitive: false
        },
        {
          id: uid('q'),
          type: 'multiple-choice',
          question: 'Đại dương nào lớn nhất trên Trái Đất?',
          image: '',
          points: 1,
          options: [
            { id: uid('o'), text: 'Đại Tây Dương', isCorrect: false },
            { id: uid('o'), text: 'Ấn Độ Dương', isCorrect: false },
            { id: uid('o'), text: 'Thái Bình Dương', isCorrect: true },
            { id: uid('o'), text: 'Bắc Băng Dương', isCorrect: false }
          ]
        }
      ]
    },
    {
      id: 'sample_2',
      mine: false,
      title: 'Toán học vui',
      description: 'Luyện tư duy nhanh với các câu hỏi toán đơn giản, phù hợp mọi lứa tuổi.',
      category: 'Toán học',
      coverImage: 'https://images.unsplash.com/photo-1509228468518-180dd4864904?auto=format&fit=crop&w=1200&q=70',
      createdAt: now - 86400000 * 2,
      updatedAt: now - 86400000 * 2,
      questions: [
        {
          id: uid('q'),
          type: 'short-answer',
          question: 'Kết quả của 15 × 8 là bao nhiêu?',
          image: '',
          points: 1,
          answerType: 'number',
          acceptedAnswers: ['120'],
          caseSensitive: false
        },
        {
          id: uid('q'),
          type: 'multiple-choice',
          question: 'Số nào sau đây là số nguyên tố?',
          image: '',
          points: 1,
          options: [
            { id: uid('o'), text: '21', isCorrect: false },
            { id: uid('o'), text: '29', isCorrect: true },
            { id: uid('o'), text: '33', isCorrect: false },
            { id: uid('o'), text: '39', isCorrect: false }
          ]
        },
        {
          id: uid('q'),
          type: 'true-false',
          question: 'Đánh giá các phát biểu sau:',
          image: '',
          points: 1,
          statements: [
            { id: uid('s'), text: 'Tổng ba góc trong một tam giác bằng 180°.', isCorrect: true },
            { id: uid('s'), text: 'Số 0 là số nguyên dương.', isCorrect: false }
          ]
        },
        {
          id: uid('q'),
          type: 'short-answer',
          question: 'Căn bậc hai của 81 là bao nhiêu?',
          image: '',
          points: 1,
          answerType: 'number',
          acceptedAnswers: ['9'],
          caseSensitive: false
        }
      ]
    },
    {
      id: 'sample_3',
      mine: false,
      title: 'Kiến thức công nghệ',
      description: 'Kiểm tra hiểu biết của bạn về Internet, máy tính và công nghệ hiện đại.',
      category: 'Công nghệ',
      coverImage: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1200&q=70',
      createdAt: now - 86400000,
      updatedAt: now - 86400000,
      questions: [
        {
          id: uid('q'),
          type: 'multiple-choice',
          question: 'HTML là viết tắt của cụm từ nào?',
          image: '',
          points: 1,
          options: [
            { id: uid('o'), text: 'HyperText Markup Language', isCorrect: true },
            { id: uid('o'), text: 'High Transfer Machine Language', isCorrect: false },
            { id: uid('o'), text: 'Hyperlink and Text Management Language', isCorrect: false },
            { id: uid('o'), text: 'Home Tool Markup Language', isCorrect: false }
          ]
        },
        {
          id: uid('q'),
          type: 'true-false',
          question: 'Chọn Đúng hoặc Sai cho các nhận định sau:',
          image: '',
          points: 1,
          statements: [
            { id: uid('s'), text: 'CPU được xem là "bộ não" của máy tính.', isCorrect: true },
            { id: uid('s'), text: 'RAM lưu trữ dữ liệu vĩnh viễn ngay cả khi tắt máy.', isCorrect: false },
            { id: uid('s'), text: 'HTTPS an toàn hơn HTTP.', isCorrect: true }
          ]
        },
        {
          id: uid('q'),
          type: 'short-answer',
          question: 'Hệ điều hành mã nguồn mở phổ biến trên máy chủ có tên là gì?',
          image: '',
          points: 1,
          answerType: 'text',
          acceptedAnswers: ['Linux', 'GNU/Linux'],
          caseSensitive: false
        }
      ]
    }
  ];
}
